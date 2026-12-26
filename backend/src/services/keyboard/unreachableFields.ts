import { randomUUID } from "node:crypto";
import type { AccessibilityFinding } from "../../types/report.js";

// Fields the Tab key walks past (2.1.1 Keyboard).
//
// A field with tabindex="-1" is on screen, a mouse can click into it, and
// the Tab key never stops there. The US federal test case TC01.A-1-fail-1 is
// a delivery form with two such fields; the walk recorded every other field
// and said nothing about them, because it only reads the stops it makes.
//
// Reported only when the walk went all the way round and did not stop there,
// and only for a field a person could see and use. Left out: a radio button
// (its group is one stop), a field inside a widget that moves the focus
// itself with the arrow keys, a read-only value, a file field behind its own
// button, a number beside its slider, and a field that is off screen or
// covered, which is how spam traps are hidden.

export interface UnreachableField {
  selector: string;
  label: string;
}

/** In-page and self-contained: a script string, run after the walk. */
export const FIND_UNREACHABLE_FIELDS = String.raw`(() => {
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
  // A layer over the page may have taken what is behind it out of the order
  // on purpose, so nothing is claimed while one is open.
  const modal = Array.from(document.querySelectorAll("dialog[open], [role='dialog'], [role='alertdialog'], [aria-modal='true']")).some((d) => d.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && d.getBoundingClientRect().height > 0);
  if (modal) return [];
  const y = scrollY;
  const found = [];
  for (const el of document.querySelectorAll("input[tabindex], select[tabindex], textarea[tabindex]")) {
    if (found.length >= 12) break;
    if (el.tabIndex >= 0 || el.disabled || el.readOnly) continue;
    if (/^(hidden|radio|file|submit|button|reset|image)$/.test(el.type)) continue;
    if (el.closest("[inert], [aria-hidden='true']")) continue;
    if (el.closest("[role='grid'], [role='treegrid'], [role='listbox'], [role='tree'], [role='menu'], [role='menubar'], [role='toolbar'], [role='tablist'], [role='radiogroup'], [role='combobox'], [role='spinbutton'], [role='application']")) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const near = el.parentElement && el.parentElement.parentElement ? el.parentElement.parentElement : el.parentElement;
    if (near && near.querySelector("input[type='range'], [role='slider']")) continue;
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 12) continue;
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (top !== el) continue;
    const label = (el.getAttribute("aria-label") || (el.labels && el.labels[0] ? el.labels[0].textContent : "") || el.title || el.placeholder || "").replace(/\s+/g, " ").trim().slice(0, 60);
    found.push({ selector: cssPath(el), label });
  }
  scrollTo(0, y);
  return found;
})()`;

/** One finding for the page: the same attribute is behind each. */
export function evaluateUnreachableFields(fields: UnreachableField[] | undefined): AccessibilityFinding[] {
  const first = fields?.[0];
  if (!fields || !first) return [];
  const names = fields.filter((f) => f.label).map((f) => `"${f.label.replace(/"/g, "'")}"`);
  const named = names.length > 0 ? ` ${fields.length === 1 ? "It is" : names.length > 3 ? "Among them are" : "They are"} ${names.slice(0, 3).join(", ").replace(/, ([^,]*)$/, " and $1")}.` : "";
  return [
    {
      id: randomUUID(),
      source: "automated",
      severity: "serious",
      category: "accessibility",
      selector: first.selector,
      ruleId: "keyboard-field-skipped",
      wcagCriterion: "2.1.1",
      wcagLevel: "A",
      helpUrl: "https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html",
      description: `The Tab key skips ${fields.length === 1 ? "a form field that is" : `${fields.length} form fields that are`} on screen and working. A mouse can click into ${fields.length === 1 ? "it" : "them"}.${named}`,
      suggestedFix: `Remove tabindex="-1" from the field. A form field takes its place in the Tab order without any tabindex.`,
    },
  ];
}
