import type { Page } from "playwright";
import { randomUUID } from "node:crypto";
import type { AccessibilityFinding } from "../../types/report.js";

// 1.4.13 Content on Hover or Focus, the "dismissible" part.
//
// Something that opens over the page when the pointer rests on a control, or
// when the control takes focus, has to close without moving either. W3C
// published the failure as technique F114 on 2 November 2026, with a test
// that a browser can carry out: open it, see whether it covers other content,
// press Escape without moving, look again.
//
// What is scored is only what is proved. All of these were seen:
//   - it was not on the page before the pointer or the focus arrived;
//   - it lies over text or a picture that is visible once it has gone;
//   - Escape left it open;
//   - it closed when the pointer or the focus went away, so the pointer or
//     the focus is what opened it, and not a timer that ran out just then;
//   - no other accepted way to close it was left untried. F114 also accepts a
//     click in place that does nothing else. On plain text the click is made.
//     On a link a click follows the link, so it is not a way to close
//     anything. On a button it might be, and pressing a stranger's button to
//     find out is not this scan's business, so that goes to the checks a
//     person makes by hand.
//
// Two of the technique's own exceptions are kept: a message about an input
// error is skipped, and so is anything that covers nothing. The browser's
// own title tooltip is outside this pass; analyzeInteraction.ts has it.
//
// A quiet result is not a pass. A tooltip drawn as a ::after, one inside a
// shadow root and one past the sixth control are all invisible to this, so
// 1.4.13 stays "needs a person" in the table when nothing is found.

export interface HoverContentResult {
  selector: string;
  /** The control's own words, for the sentence that names it. */
  text: string;
  trigger: "hover" | "focus";
  /** The first words of what opened. */
  content: string;
  /** Text it covered, as the page wrote it. Empty where it covered a picture. */
  covered: string;
  /** "stays-open" is the proved failure; "undecided" is a control whose
   *  click might have closed it and was not pressed. */
  outcome: "closed" | "stays-open" | "undecided";
}

type Kind = "link" | "control" | "plain";

const MAX_TRIGGERS = 6;
const HELPERS = String.raw`
  const shown = (el) => {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 4 && r.height >= 4 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  };
  const words = (el, n) => (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, n);
`;

/** Controls that look likely to show something on hover or focus. A field is
 *  never one: what opens beside it is a list of suggestions or an error. */
const FIND_TRIGGERS = String.raw`(() => {
  ${HELPERS}
  const cssPath = (el) => {
    if (el.id && document.querySelectorAll("#" + CSS.escape(el.id)).length < 2) return "#" + CSS.escape(el.id);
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
  const found = [];
  const shapes = new Map();
  const add = (el) => {
    if (!el || found.length >= ${MAX_TRIGGERS} || found.some((f) => f.el === el || f.el.contains(el) || el.contains(f.el))) return;
    if (el === document.body || el === document.documentElement) return;
    if (el.matches("input, select, textarea, iframe, [contenteditable], :disabled, [aria-disabled='true']")) return;
    if (el.closest("[role='dialog'], dialog")) return;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.width * r.height > innerWidth * innerHeight * 0.25) return;
    // Two of a kind is enough: a bar of eight menus is one piece of code.
    const shape = el.tagName + "|" + (el.parentElement ? el.parentElement.tagName + el.parentElement.className : "");
    if ((shapes.get(shape) || 0) >= 2) return;
    shapes.set(shape, (shapes.get(shape) || 0) + 1);
    const link = el.closest("a[href]");
    const href = link ? link.getAttribute("href") : "";
    // A link marked as a toggle may be scripted to open and close the menu on
    // a click instead of going anywhere, so it counts as a control.
    const goes = !!link && !/^(#|javascript:)/i.test(href.trim()) && !link.matches("[role], [aria-expanded], [data-toggle], [data-bs-toggle]");
    const control = el.closest("a, button, summary, label, [role], [onclick]") || getComputedStyle(el).cursor === "pointer";
    found.push({ el, selector: cssPath(el), text: (el.getAttribute("aria-label") || words(el, 60)).trim(), kind: goes ? "link" : control ? "control" : "plain" });
  };
  const hidden = (el) => !shown(el);
  // A tooltip in the markup names its trigger, or sits beside it.
  for (const tip of document.querySelectorAll("[role='tooltip']")) {
    if (!hidden(tip)) continue;
    const by = tip.id ? document.querySelector("[aria-describedby~='" + CSS.escape(tip.id) + "'], [aria-labelledby~='" + CSS.escape(tip.id) + "']") : null;
    add(by || tip.previousElementSibling || tip.parentElement);
  }
  for (const el of document.querySelectorAll("[data-tooltip], [data-tippy-content], [data-bs-toggle='tooltip'], [data-toggle='tooltip'], [interestfor], [data-bs-trigger~='hover']")) add(el);
  // A link or button in a menu bar with a closed list beside it.
  for (const item of document.querySelectorAll("nav li, header li, [role='menubar'] > *")) {
    const own = item.querySelector(":scope > a, :scope > button, :scope > span");
    if (!own) continue;
    const sub = Array.from(item.children).find((c) => c !== own && c.querySelectorAll("a").length > 1 && hidden(c));
    if (sub) add(own);
  }
  for (const el of document.querySelectorAll("[aria-haspopup]:not([aria-haspopup='dialog']):not([aria-haspopup='false'])")) add(el);
  return found.map(({ selector, text, kind }) => ({ selector, text, kind }));
})()`;

const at = (selector: string) => `document.querySelector(${JSON.stringify(selector)})`;

/** Everything on screen now, to compare with after the pointer arrives. */
const REMEMBER = String.raw`(() => {
  ${HELPERS}
  window.__a11yHover = { before: new Set(Array.from(document.body.querySelectorAll("*")).slice(0, 8000).filter(shown)) };
})()`;

/** What appeared, and what of the page is under it. */
const APPEARED = (selector: string) => String.raw`(() => {
  ${HELPERS}
  const state = window.__a11yHover;
  const trigger = ${at(selector)};
  if (!state || !trigger) return null;
  const fresh = Array.from(document.body.querySelectorAll("*")).slice(0, 8000).filter((el) => !state.before.has(el) && shown(el));
  const isFresh = new Set(fresh);
  const outer = fresh.filter((el) => !isFresh.has(el.parentElement) && !el.contains(trigger) && !trigger.contains(el));
  const sized = outer.map((el) => ({ el, r: el.getBoundingClientRect() })).filter((x) => x.r.width * x.r.height >= 400 && words(x.el, 20).length > 1);
  sized.sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height);
  if (sized.length === 0) return null;
  const pop = sized[0].el;
  // An input error is the technique's own exception.
  if (pop.matches("[role='alert']") || pop.querySelector("[role='alert']") || document.querySelector("[aria-invalid='true'][aria-describedby~='" + CSS.escape(pop.id || "-") + "']")) return null;
  const p = pop.getBoundingClientRect();
  const solid = [pop, ...pop.querySelectorAll("*")].some((el) => {
    const c = getComputedStyle(el);
    const alpha = /rgba\([^)]*,\s*([\d.]+)\)/.exec(c.backgroundColor);
    return c.backgroundImage !== "none" || (c.backgroundColor !== "transparent" && (!alpha || Number(alpha[1]) > 0.5));
  });
  const over = (x, y) => {
    const top = document.elementFromPoint(x, y);
    if (!top) return false;
    return pop.contains(top) || (solid && getComputedStyle(pop).pointerEvents === "none");
  };
  const covered = [];
  const consider = (el, r, text) => {
    const left = Math.max(p.left, r.left, 0), right = Math.min(p.right, r.right, innerWidth);
    const top = Math.max(p.top, r.top, 0), bottom = Math.min(p.bottom, r.bottom, innerHeight);
    if (right - left < 8 || bottom - top < 8) return;
    const x = (left + right) / 2, y = (top + bottom) / 2;
    if (over(x, y)) covered.push({ el, x, y, text });
  };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let seen = 0;
  for (let n = walk.nextNode(); n && seen < 6000 && covered.length < 12; n = walk.nextNode(), seen++) {
    const el = n.parentElement;
    const text = n.data.replace(/\s+/g, " ").trim();
    if (!el || text.length < 2 || pop.contains(el) || trigger.contains(el) || !state.before.has(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) consider(el, r, text.slice(0, 60));
  }
  for (const img of document.querySelectorAll("img, video, canvas")) {
    if (!pop.contains(img) && !trigger.contains(img) && state.before.has(img)) consider(img, img.getBoundingClientRect(), "");
  }
  state.pop = pop;
  state.covered = covered;
  return { content: words(pop, 60), covers: covered.length > 0 };
})()`;

const STILL_OPEN = String.raw`(() => {
  ${HELPERS}
  const s = window.__a11yHover;
  return !!(s && s.pop && s.pop.isConnected && shown(s.pop));
})()`;

/** Once it has gone: was the content under it really on show? Text that
 *  something else hides as well was not hidden by this. */
const WAS_COVERED = String.raw`(() => {
  const s = window.__a11yHover;
  if (!s || !s.covered) return null;
  const hit = s.covered.find((c) => {
    const top = document.elementFromPoint(c.x, c.y);
    return !!top && (top === c.el || top.contains(c.el) || c.el.contains(top));
  });
  return hit ? { text: hit.text } : null;
})()`;

async function openFor(page: Page, budgetMs: number): Promise<boolean> {
  const until = Date.now() + budgetMs;
  while (Date.now() < until) {
    if (!(await page.evaluate(STILL_OPEN))) return false;
    await page.waitForTimeout(100);
  }
  return (await page.evaluate(STILL_OPEN)) as boolean;
}

/**
 * Rest the pointer on up to six likely controls, then focus them, and press
 * Escape on whatever opens. Nothing is followed, submitted or typed. Six
 * controls that show nothing cost about six seconds, so the caller's budget
 * decides how many are reached; the ones already measured stand.
 */
export async function probeHoverContent(page: Page, budgetMs: number): Promise<HoverContentResult[]> {
  const deadline = Date.now() + budgetMs;
  const url = page.url();
  const results: HoverContentResult[] = [];
  const triggers = (await page.evaluate(FIND_TRIGGERS)) as Array<{ selector: string; text: string; kind: Kind }>;

  const away = async () => {
    await page.mouse.move(0, 0);
    await page.evaluate(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`);
  };

  for (const t of triggers) {
    for (const trigger of ["hover", "focus"] as const) {
      // One control and one way of opening it takes up to 3 s when it fails.
      if (Date.now() > deadline - 3000) return results;
      try {
        await away();
        await page.evaluate(`${at(t.selector)}?.scrollIntoView({ block: "center", behavior: "instant" })`);
        await page.waitForTimeout(150);
        await page.evaluate(REMEMBER);

        if (trigger === "hover") {
          const point = (await page.evaluate(`(() => {
            const el = ${at(t.selector)};
            if (!el) return null;
            const r = el.getBoundingClientRect();
            const x = r.left + r.width / 2, y = r.top + r.height / 2;
            const top = document.elementFromPoint(x, y);
            return top && (el.contains(top) || top.contains(el)) ? { x, y } : null;
          })()`)) as { x: number; y: number } | null;
          if (!point) continue;
          await page.mouse.move(point.x, point.y, { steps: 3 });
        } else {
          const focused = await page.evaluate(`(() => { const el = ${at(t.selector)}; el?.focus({ preventScroll: true }); return !!el && document.activeElement === el; })()`);
          if (!focused) continue;
        }

        const read = async () =>
          (await page.evaluate(APPEARED(t.selector))) as { content: string; covers: boolean } | null;
        let appeared = false;
        for (let i = 0; i < 4 && !appeared; i++) {
          await page.waitForTimeout(150);
          appeared = (await read()) !== null;
        }
        if (!appeared) continue;
        // Read again once it has finished sliding or fading in.
        await page.waitForTimeout(250);
        const opened = await read();
        if (!opened?.covers) continue;

        await page.keyboard.press("Escape");
        let open = await openFor(page, 800);
        if (open && trigger === "hover" && t.kind === "plain") {
          await page.mouse.down();
          await page.mouse.up();
          open = await openFor(page, 500);
          if (page.url() !== url) {
            await page.goBack({ timeout: 4000 }).catch(() => undefined);
            return results;
          }
        }

        await away();
        if (open && (await openFor(page, 900))) {
          // It stays whatever the pointer does, so the pointer is not what
          // holds it open. The next control is compared with the page as it
          // is now, this included.
          break;
        }
        const covered = (await page.evaluate(WAS_COVERED)) as { text: string } | null;
        if (!covered) continue;
        results.push({
          selector: t.selector,
          text: t.text,
          trigger,
          content: opened.content,
          covered: covered.text,
          outcome: !open ? "closed" : t.kind === "control" ? "undecided" : "stays-open",
        });
        // One control, one verdict: focus on top of a failed hover is the
        // same missing Escape handler.
        if (open) break;
      } catch {
        // A page that tears down mid-hover tells us nothing about this one.
      }
    }
  }
  await away().catch(() => undefined);
  return results;
}

const quoted = (text: string) => `"${text.replace(/"/g, "'").slice(0, 40).trim()}"`;

/** One finding for the page: the same missing handler is behind each. */
export function evaluateHoverContent(results: HoverContentResult[] | undefined): AccessibilityFinding[] {
  const failed = (results ?? []).filter((r) => r.outcome === "stays-open");
  if (failed.length === 0) return [];
  const first = failed[0];
  const by = first.trigger === "hover" ? "pointer" : "keyboard focus";
  const on = first.text ? ` on ${quoted(first.text)}` : "";
  const under = first.covered ? `the text ${quoted(first.covered)}` : "a picture";
  return [
    {
      id: randomUUID(),
      source: "automated",
      severity: "moderate",
      category: "accessibility",
      selector: first.selector,
      ruleId: "hover-content-stays-open",
      wcagCriterion: "1.4.13",
      wcagLevel: "AA",
      helpUrl: "https://www.w3.org/WAI/WCAG22/Techniques/failures/F114",
      description:
        `With the ${by}${on}, a panel opened over ${under}. Pressing Escape did not close it. It closed only when the ${by} moved away.` +
        (failed.length > 1 ? ` The same happened on ${failed.length} controls the scan tried.` : ""),
      suggestedFix:
        "Listen for the Escape key on the document while the panel is open, and hide the panel without moving the focus. A panel shown only by a CSS :hover or :focus rule cannot do this, so add a class from script that hides it until the pointer or focus leaves.",
    },
  ];
}
