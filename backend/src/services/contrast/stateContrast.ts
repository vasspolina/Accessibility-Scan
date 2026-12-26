import type { Page } from "playwright";
import { randomUUID } from "node:crypto";
import type { AccessibilityFinding } from "../../types/report.js";
import { axeTargetToSelector, type AxeRunResult } from "../render/renderPage.js";

// Text contrast while the pointer or the keyboard is on the text (1.4.3).
//
// The main run measures the page at rest. A colour that arrives with :hover
// or :focus was never seen, and 1.4.3 covers it: the text is still text while
// someone is pointing at it. The US federal case TC08.A-2-fail-3 is a heading
// that turns violet on white under the pointer.
//
// What is tried: the elements the page's own :hover and :focus rules are
// written for, where the stylesheet can be read, and a sample of links and
// buttons for the stylesheets that cannot (another origin). The real pointer
// is put on each, or the real focus. Only where a colour changed does axe
// run, on that element alone, so the verdict is axe's own.

export interface StateContrastResult {
  selector: string;
  state: "hover" | "focus";
  text: string;
  /** axe's measured ratio and the one it needed, when it gave them. */
  ratio?: number;
  needed?: number;
}

const MAX_TRIED = 24;

const FIND_STATEFUL = String.raw`(() => {
  const cssPath = (el) => {
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && (parts.length < 6 || document.querySelectorAll(parts.join(" > ")).length > 1)) {
      if (node.id && document.querySelectorAll("#" + CSS.escape(node.id)).length < 2) { parts.unshift("#" + CSS.escape(node.id)); break; }
      let sel = node.tagName.toLowerCase();
      const parent = node.parentElement;
      if (parent) {
        const same = Array.from(parent.children).filter((c) => c.tagName === node.tagName);
        if (same.length > 1) sel += ":nth-of-type(" + (same.indexOf(node) + 1) + ")";
      }
      parts.unshift(sel);
      node = parent;
    }
    return parts.join(" > ");
  };
  const splitTop = (s) => {
    const out = [];
    let depth = 0, from = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "(" || s[i] === "[") depth++;
      else if (s[i] === ")" || s[i] === "]") depth--;
      else if (s[i] === "," && depth === 0) { out.push(s.slice(from, i)); from = i + 1; }
    }
    out.push(s.slice(from));
    return out.map((x) => x.trim()).filter(Boolean);
  };
  const COLOURS = ["color", "background-color", "background-image", "opacity", "-webkit-text-fill-color"];
  const hosts = [];
  const read = (rules, parentSelector) => {
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule && !matchMedia(rule.media.mediaText).matches) continue;
      const own = rule.selectorText ? (parentSelector ? rule.selectorText.replace(/&/g, ":is(" + parentSelector + ")") : rule.selectorText) : parentSelector;
      if (rule.style && own && /:(hover|focus)/.test(own) && COLOURS.some((p) => rule.style.getPropertyValue(p))) {
        for (const one of splitTop(own)) {
          const m = /:(hover|focus-visible|focus-within|focus)\b/.exec(one);
          if (!m || m[1] === "focus-within") continue;
          // What has to be pointed at is everything up to the pseudo-class,
          // with the rest of that compound selector kept on it.
          const rest = one.slice(m.index + m[0].length);
          const compound = /^[^\s>+~]*/.exec(rest)[0].replace(/::?(before|after|hover|focus-visible|focus-within|focus|active)\b/g, "");
          hosts.push({ selector: (one.slice(0, m.index) + compound).replace(/:(hover|focus-visible|focus)\b/g, "") || "*", state: m[1] === "hover" ? "hover" : "focus" });
        }
      }
      if (rule.cssRules && rule.cssRules.length) read(rule.cssRules, own || parentSelector);
    }
  };
  let unread = false;
  for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) {
    try { read(sheet.cssRules, ""); } catch { unread = true; }
  }
  const usable = (el) => {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || !(el.innerText || "").trim()) return false;
    if (el.matches(":disabled, [aria-disabled='true']") || el === document.body || el === document.documentElement) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 4 && r.height >= 4 && r.width * r.height < innerWidth * innerHeight * 0.4;
  };
  const out = [];
  const seen = new Set();
  const add = (el, state) => {
    if (out.length >= ${MAX_TRIED} || !usable(el)) return false;
    const key = state + "|" + el.tagName + "|" + el.className + "|" + getComputedStyle(el).color + "|" + getComputedStyle(el).backgroundColor;
    if (seen.has(key)) return false;
    seen.add(key);
    out.push({ selector: cssPath(el), state });
    return true;
  };
  for (const h of hosts) {
    let matches = [];
    try { matches = Array.from(document.querySelectorAll(h.selector)).slice(0, 60); } catch { continue; }
    let taken = 0;
    for (const el of matches) if (add(el, h.state) && ++taken >= 2) break;
  }
  if (unread) {
    for (const el of Array.from(document.querySelectorAll("a[href], button, [role='button'], summary")).slice(0, 300)) { add(el, "hover"); add(el, "focus"); }
  }
  return out;
})()`;

const LOOK = (selector: string) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return "";
  return [el, ...Array.from(el.querySelectorAll("*")).slice(0, 40)].map((n) => { const c = getComputedStyle(n); return c.color + c.backgroundColor + c.backgroundImage + c.opacity; }).join("|");
})()`;

export async function probeStateContrast(page: Page, budgetMs: number): Promise<StateContrastResult[]> {
  const deadline = Date.now() + budgetMs;
  const tried = (await page.evaluate(FIND_STATEFUL)) as Array<{ selector: string; state: "hover" | "focus" }>;
  if (tried.length === 0) return [];
  // A colour is measured where it ends up, not on its way there.
  const still = await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; }" });
  const results: StateContrastResult[] = [];
  const away = async () => {
    await page.mouse.move(0, 0);
    await page.evaluate("document.activeElement && document.activeElement.blur && document.activeElement.blur()");
  };
  try {
    // A key press puts the browser in keyboard mode, so that a scripted focus
    // shows the :focus-visible style a person using Tab would see.
    await page.keyboard.press("Shift");
    for (const t of tried) {
      if (Date.now() > deadline) break;
      try {
        await away();
        const point = (await page.evaluate(`(() => {
          const el = document.querySelector(${JSON.stringify(t.selector)});
          if (!el) return null;
          el.scrollIntoView({ block: "center" });
          const r = el.getClientRects()[0];
          if (!r) return null;
          const x = r.left + r.width / 2, y = r.top + r.height / 2;
          const top = document.elementFromPoint(x, y);
          return top && el.contains(top) ? { x, y } : null;
        })()`)) as { x: number; y: number } | null;
        if (!point) continue;
        const before = await page.evaluate(LOOK(t.selector));
        if (t.state === "hover") await page.mouse.move(point.x, point.y);
        else await page.evaluate(`document.querySelector(${JSON.stringify(t.selector)}).focus()`);
        await page.waitForTimeout(40);
        if ((await page.evaluate(LOOK(t.selector))) === before) continue;
        const run = (await page.evaluate(
          (sel) =>
            (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<unknown> } }).axe.run(
              { include: [[sel]] },
              { runOnly: { type: "rule", values: ["color-contrast"] } }
            ),
          t.selector
        )) as AxeRunResult;
        for (const v of run.violations) {
          for (const n of v.nodes) {
            const selector = axeTargetToSelector(n.target);
            const data = (n as unknown as { any?: Array<{ data?: { contrastRatio?: number; expectedContrastRatio?: string } }> }).any?.[0]?.data;
            const text = await page
              .evaluate(`((document.querySelector(${JSON.stringify(selector)}) || {}).innerText || "").replace(/\\s+/g, " ").trim().slice(0, 60)`)
              .catch(() => "");
            results.push({
              selector,
              state: t.state,
              text: String(text),
              ratio: data?.contrastRatio,
              needed: data?.expectedContrastRatio ? parseFloat(data.expectedContrastRatio) : undefined,
            });
          }
        }
      } catch {
        // An element that went away under the pointer.
      }
    }
  } finally {
    await away().catch(() => {});
    await still.evaluate((el) => (el as Element).remove()).catch(() => {});
    await page.evaluate("scrollTo(0, 0)").catch(() => {});
  }
  return results;
}

/**
 * One finding for the page. Text the resting run already failed is left out:
 * the same words in the same bad colour are one fault, not two.
 */
export function evaluateStateContrast(results: StateContrastResult[] | undefined, atRest: AxeRunResult): AccessibilityFinding[] {
  const failingAtRest = new Set(atRest.violations.filter((v) => v.id === "color-contrast").flatMap((v) => v.nodes.map((n) => axeTargetToSelector(n.target))));
  const bySelector = new Map<string, StateContrastResult>();
  for (const r of results ?? []) {
    if (!failingAtRest.has(r.selector) && !bySelector.has(r.selector)) bySelector.set(r.selector, r);
  }
  const fresh = [...bySelector.values()];
  const first = fresh[0];
  if (!first) return [];
  const when = first.state === "hover" ? "while the pointer is on it" : "while the keyboard is on it";
  const measured = first.ratio && first.needed ? ` It measures ${first.ratio} to 1 and needs ${first.needed} to 1.` : "";
  return [
    {
      id: randomUUID(),
      source: "automated",
      severity: "serious",
      category: "accessibility",
      wcagCriterion: "1.4.3",
      wcagLevel: "AA",
      ruleId: "color-contrast-state",
      selector: first.selector,
      description:
        `${first.text ? `The text "${first.text.replace(/"/g, "'")}"` : "A piece of text"} falls below the required contrast ${when}.${measured}` +
        (fresh.length > 1 ? ` The same goes for ${fresh.length - 1} more ${fresh.length === 2 ? "piece" : "pieces"} of text on this page.` : ""),
      suggestedFix:
        "Check the colours in the :hover and :focus styles the same way as the ones at rest: ordinary text needs 4.5 to 1 against what it sits on, and large text 3 to 1.",
      helpUrl: "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html",
    },
  ];
}
