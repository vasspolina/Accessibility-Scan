import type { Page, Route } from "playwright";
import { randomUUID } from "node:crypto";
import type { AccessibilityFinding } from "../../types/report.js";

// 3.2.2 On Input: changing a field must not change the page around the person
// using it, unless they were told it would.
//
// Each field is operated from the keyboard the way a person would: a list
// gets another option, a radio button or checkbox is pressed with Space, a
// text field gets one letter and is left with Tab. Three outcomes are proved
// failures, the ones the US federal test cases show (TC10.C-3-fail-1 to 3):
//   - the page was left, or a new window opened;
//   - choosing in a list, radio group or checkbox put the focus somewhere
//     else;
//   - leaving a text field took the form's own fields off the page.
//
// Nothing leaves the browser. A navigation is answered with an empty 204,
// which leaves the document where it is, every other request is aborted, and
// window.open only records that it was called.
//
// What is not scored: a field whose own words say what it does ("opens in a
// new window", "the page reloads"), because the criterion allows that; a
// filter that updates the results under it or the address bar, which changes
// content without moving the person; and focus moving on from a text field,
// which Tab does anyway.
//
// A quiet result is not a pass. Only a few fields are tried, and only once.

export type InputChange = "page" | "window" | "focus" | "form-removed";

export interface InputChangeResult {
  selector: string;
  kind: "select" | "radio" | "checkbox" | "text";
  /** The field's name, as its label gives it. */
  label: string;
  change: InputChange;
  /** Seen during the Tab walk: the field was passed through, and nothing typed. */
  untouched?: boolean;
  /** What took the focus, when that is what happened. */
  focusWentTo?: string;
}

const MAX_CHOICES = 6;
const MAX_TEXT = 5;

const FIND_FIELDS = String.raw`(() => {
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
  const words = (el) => (el ? el.textContent || "" : "").replace(/\s+/g, " ").trim();
  const byIds = (ids) => (ids || "").split(/\s+/).filter(Boolean).map((id) => words(document.getElementById(id))).join(" ").trim();
  // Said beforehand, in the field's own name, its description or its group's.
  const ADVISED = /automatic|new (window|tab)|open|reload|refresh|will (take|go|move|change|update|submit)|jump|automatisch|neue[sn]? (fenster|tab)|öffnet|lädt|wechselt|nouvel(le)? (fenêtre|onglet)|ouvre|recharge|nueva (ventana|pestaña)|abre|recarga/i;
  const choices = [], texts = [];
  for (const el of document.querySelectorAll("select, input, textarea")) {
    if (el.disabled || el.readOnly || el.tabIndex < 0) continue;
    if (el.closest("[inert], [aria-hidden='true'], dialog, [role='dialog'], [role='search']")) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    let kind = "";
    if (el.tagName === "SELECT") {
      if (el.multiple || Array.from(el.options).filter((o) => !o.disabled).length < 2) continue;
      kind = "select";
    } else if (el.tagName === "TEXTAREA") kind = "text";
    else if (el.type === "radio" || el.type === "checkbox") {
      const group = el.type + "|" + (el.name || cssPath(el));
      if (el.checked && el.type === "radio") continue;
      // The last button of a group is where a page decides the person has
      // finished, so it stands for the group.
      const earlier = el.type === "radio" ? choices.findIndex((c) => c.group === group) : -1;
      if (earlier >= 0) choices.splice(earlier, 1);
      kind = el.type;
    } else if (/^(text|email|tel|url|number|password|search)$/.test(el.type) && el.getAttribute("role") !== "combobox" && !el.list) kind = "text";
    if (!kind) continue;
    const label = (el.getAttribute("aria-label") || byIds(el.getAttribute("aria-labelledby")) || words(el.labels && el.labels[0]) || el.title || "").slice(0, 60);
    const set = el.closest("fieldset, [role='group'], [role='radiogroup']");
    const said = [label, byIds(el.getAttribute("aria-describedby")), set ? words(set.querySelector("legend")) + " " + byIds(set.getAttribute("aria-describedby")) + " " + byIds(set.getAttribute("aria-labelledby")) : ""].join(" ");
    if (ADVISED.test(said)) continue;
    (kind === "text" ? texts : choices).push({ selector: cssPath(el), kind, label, group: el.type + "|" + (el.name || cssPath(el)) });
  }
  // Lists first, the commonest place for this fault. Text fields from the
  // end, for the same reason as the last radio button.
  const lists = choices.filter((c) => c.kind === "select"), rest = choices.filter((c) => c.kind !== "select");
  return lists.concat(rest).slice(0, ${MAX_CHOICES}).concat(texts.reverse().slice(0, ${MAX_TEXT})).map(({ selector, kind, label }) => ({ selector, kind, label }));
})()`;

/* The Tab walk leaves every field on the page, so a page that acts on that
   has acted before the probe below gets to it: the federal sample page had no
   form left. The walk is therefore bracketed by these two. */
export const REMEMBER_FIELDS = String.raw`(() => {
  window.__a11yFields = Array.from(document.querySelectorAll("input:not([type='hidden']), select, textarea")).filter((el) => el.checkVisibility()).slice(0, 200).map((el) => ({
    el,
    label: (el.getAttribute("aria-label") || (el.labels && el.labels[0] ? el.labels[0].textContent : "") || el.title || "").replace(/\s+/g, " ").trim().slice(0, 60),
  }));
  for (const f of window.__a11yFields) f.el.addEventListener("blur", () => { window.__a11yLastLeft = f; }, { once: true, capture: true });
})()`;

/**
 * The field the walk had just left when the form went. Two fields at least
 * have to be gone, and fewer be on the page than before: a search box that
 * closes behind the person is one field, and a script that redraws its form
 * puts as many back.
 */
export const FIELDS_GONE = String.raw`(() => {
  const before = window.__a11yFields || [];
  const last = window.__a11yLastLeft;
  delete window.__a11yFields;
  delete window.__a11yLastLeft;
  const gone = before.filter((f) => !f.el.isConnected);
  const now = Array.from(document.querySelectorAll("input:not([type='hidden']), select, textarea")).filter((el) => el.checkVisibility()).length;
  if (!last || gone.length < 2 || now >= before.length || last.el.isConnected) return [];
  return [{ selector: last.el.id ? "#" + CSS.escape(last.el.id) : last.el.name ? last.el.tagName.toLowerCase() + "[name=" + JSON.stringify(last.el.name) + "]" : last.el.tagName.toLowerCase(), kind: "text", label: last.label, change: "form-removed", untouched: true }];
})()`;

const at = (selector: string) => `document.querySelector(${JSON.stringify(selector)})`;

const HOLD = `(() => {
  window.__a11yInput = { opened: 0, submitted: false, open: window.open, submit: HTMLFormElement.prototype.submit };
  window.open = () => { window.__a11yInput.opened++; return null; };
  HTMLFormElement.prototype.submit = function () { window.__a11yInput.submitted = true; };
  // On the window, so the page's own handlers have run. One that stopped the
  // submit is updating the page in place, which is not leaving it.
  window.__a11yInput.hold = (e) => {
    if (e.defaultPrevented) return;
    e.preventDefault();
    window.__a11yInput.submitted = true;
  };
  window.addEventListener("submit", window.__a11yInput.hold);
})()`;

const RELEASE = `(() => {
  const s = window.__a11yInput;
  if (!s) return;
  window.open = s.open;
  HTMLFormElement.prototype.submit = s.submit;
  window.removeEventListener("submit", s.hold);
  delete window.__a11yInput;
})()`;

const countFields = `Array.from(document.querySelectorAll("input:not([type='hidden']), select, textarea")).filter((el) => el.checkVisibility()).length`;

/**
 * Runs last in the render, after the form test: a field that changes the page
 * leaves a page no other probe should measure.
 */
export async function probeInputChange(page: Page, budgetMs: number): Promise<InputChangeResult[]> {
  const deadline = Date.now() + budgetMs;
  const fields = (await page.evaluate(FIND_FIELDS)) as Array<Pick<InputChangeResult, "selector" | "kind" | "label">>;
  if (fields.length === 0) return [];

  const results: InputChangeResult[] = [];
  let left = false;
  const block = (route: Route) => {
    const request = route.request();
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      left = true;
      return route.fulfill({ status: 204, body: "" });
    }
    return route.abort("blockedbyclient");
  };
  // window.open is replaced in the page; a link with a target still makes a
  // real window, which is shut again here.
  let popup = false;
  const onPopup = (p: Page) => {
    popup = true;
    void p.close().catch(() => {});
  };
  const onDialog = (d: { dismiss(): Promise<void> }) => void d.dismiss().catch(() => {});
  page.on("popup", onPopup);
  page.on("dialog", onDialog);
  await page.route("**/*", block);
  try {
    await page.evaluate(HOLD);
    for (const f of fields) {
      if (Date.now() > deadline) break;
      left = false;
      popup = false;
      try {
        const before = (await page.evaluate(`(() => {
          const el = ${at(f.selector)};
          if (!el || !el.checkVisibility()) return null;
          window.__a11yInput.opened = 0;
          window.__a11yInput.submitted = false;
          window.__a11yInput.field = el;
          el.focus();
          return document.activeElement === el ? { fields: ${countFields} } : null;
        })()`)) as { fields: number } | null;
        if (!before) continue;

        // The value goes in the way the browser's own control would put it:
        // the option selected, then input and change. An arrow key on a
        // closed list does not fire them on every platform.
        if (f.kind === "select") {
          await page.evaluate(`(() => {
            const el = ${at(f.selector)};
            const options = Array.from(el.options);
            const next = options.findIndex((o, i) => i !== el.selectedIndex && !o.disabled && o.value !== "");
            const pick = next >= 0 ? next : options.findIndex((o, i) => i !== el.selectedIndex && !o.disabled);
            if (pick < 0) return;
            options[pick].selected = true;
            el.dispatchEvent(new Event("input", { bubbles: true }));
            el.dispatchEvent(new Event("change", { bubbles: true }));
          })()`);
        } else if (f.kind === "text") {
          await page.keyboard.type("1");
          await page.keyboard.press("Tab");
        } else {
          await page.keyboard.press("Space");
        }
        await page.waitForTimeout(f.kind === "text" ? 200 : 350);

        const read = async () => (await page.evaluate(`(() => {
          const s = window.__a11yInput;
          const el = s && s.field;
          const active = document.activeElement;
          const name = (n) => (n.getAttribute("aria-label") || (n.labels && n.labels[0] && n.labels[0].textContent) || n.innerText || n.value || "").replace(/\\s+/g, " ").trim().slice(0, 40);
          return {
            opened: s ? s.opened : 0,
            submitted: !!(s && s.submitted),
            attached: !!(el && el.isConnected),
            fields: ${countFields},
            moved: !!active && active !== document.body && active !== el && !(el && el.isConnected && el.closest("label, [role='radiogroup'], [role='combobox']") && el.closest("label, [role='radiogroup'], [role='combobox']").contains(active)),
            to: active && active !== document.body ? name(active) : "",
          };
        })()`)) as { opened: number; submitted: boolean; attached: boolean; fields: number; moved: boolean; to: string };
        const leftOrOpened = (a: { opened: number; submitted: boolean }): InputChange | null =>
          a.opened > 0 || popup ? "window" : left || a.submitted ? "page" : null;

        const after = await read();
        let change = leftOrOpened(after);
        if (!change && f.kind !== "text" && after.attached && after.moved) change = "focus";
        if (!change && f.kind === "text" && !after.attached && after.fields < before.fields) change = "form-removed";
        if (!change && f.kind !== "text") {
          // Some pages act when the person moves on from the choice instead.
          await page.keyboard.press("Tab");
          await page.waitForTimeout(150);
          change = leftOrOpened(await read());
        }
        if (change) results.push({ ...f, change, ...(change === "focus" && after.to ? { focusWentTo: after.to } : {}) });
        // A field that opened a dialog, or rebuilt the form, leaves the rest
        // of the list pointing at a page that is gone.
        if (change === "form-removed") break;
        if (f.kind === "text" && after.attached) {
          await page.evaluate(`(() => { const el = ${at(f.selector)}; if (el) el.value = el.defaultValue; })()`);
        }
      } catch {
        // A field that would not take focus, or a page torn down by its own script.
      }
    }
  } finally {
    page.off("popup", onPopup);
    page.off("dialog", onDialog);
    await page.evaluate(RELEASE).catch(() => {});
    await page.unroute("**/*", block).catch(() => {});
  }
  return results;
}

const quoted = (text: string) => `"${text.replace(/"/g, "'").trim()}"`;

const WHAT: Record<InputChange, (r: InputChangeResult) => string> = {
  page: () => "sent the browser to another page",
  window: () => "opened a new window",
  focus: (r) => `moved the keyboard to ${r.focusWentTo ? quoted(r.focusWentTo) : "another control"}`,
  "form-removed": () => "took the form off the page",
};

const DID: Record<InputChangeResult["kind"], string> = {
  select: "Choosing an option in",
  radio: "Selecting",
  checkbox: "Ticking",
  text: "Typing in and then leaving",
};

/** One finding for the page, on the first field that did it. */
export function evaluateInputChange(results: InputChangeResult[] | undefined): AccessibilityFinding[] {
  const first = results?.[0];
  if (!results || !first) return [];
  const field = first.label ? quoted(first.label) : { select: "a list", radio: "a radio button", checkbox: "a checkbox", text: "a text field" }[first.kind];
  return [
    {
      id: randomUUID(),
      source: "automated",
      severity: "serious",
      category: "accessibility",
      selector: first.selector,
      ruleId: "form-changes-page",
      wcagCriterion: "3.2.2",
      wcagLevel: "A",
      helpUrl: "https://www.w3.org/WAI/WCAG22/Understanding/on-input.html",
      description:
        `${first.untouched ? "Pressing Tab to leave" : DID[first.kind]} ${field} ${WHAT[first.change](first)}. Nothing in the field's label says that it will.` +
        (results.length > 1 ? ` ${results.length} of the fields the scan tried do something like this.` : ""),
      suggestedFix:
        "Let the field only take the value, and add a button that acts on it. If the field has to act at once, say so in its label or in text before it.",
    },
  ];
}
