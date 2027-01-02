import type { AccessibilityFinding } from "../../types/report.js";

/**
 * The evidence behind a finding, in two forms a reader can check for
 * themselves:
 *
 *  - `measured`: what the check read off this one element. For contrast, the
 *    two colours, the ratio between them and the ratio this text needs. For
 *    every other axe rule, the checks that failed on the element, in axe's
 *    own words. The rule's headline ("Links must have discernible text") is
 *    the same for every element; these lines are what differs.
 *  - `codeNotes`: the part of the element's markup the fault sits in, with a
 *    sentence saying what is wrong there, and `pin`, a two or three word form
 *    of the first note for the label drawn on the screenshot.
 *
 * Both are statements of fact about the captured markup, so a note is written
 * only when the snippet itself shows it. The snippet is cut at 300 characters
 * and has class, style and data-* removed (compactHtml), so "no alt attribute"
 * is said only when the whole opening tag is there to read. Where the markup
 * cannot show the fault, there is no note: silence, never a guess.
 */

export interface CodeNote {
  /** A substring of elementSnippet; the first occurrence is the one meant. */
  mark: string;
  note: string;
}

interface AxeCheck {
  id: string;
  message?: string;
  data?: unknown;
}
interface AxeNodeChecks {
  any?: AxeCheck[];
  all?: AxeCheck[];
  none?: AxeCheck[];
}

const MAX_LINES = 4;
const MAX_LINE = 240;

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const sentence = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t && !/[.!?…]$/.test(t) ? `${t}.` : t;
};

/** What an axe check read off one element. */
export function axeNodeEvidence(ruleId: string, node: AxeNodeChecks): string[] | undefined {
  if (ruleId === "color-contrast") {
    const data = node.any?.find((c) => c.id === "color-contrast")?.data as
      | {
          fgColor?: string;
          bgColor?: string;
          contrastRatio?: number;
          fontSize?: string;
          fontWeight?: string;
          expectedContrastRatio?: string;
        }
      | undefined;
    if (data && typeof data.contrastRatio === "number" && data.contrastRatio > 0 && data.fgColor && data.bgColor) {
      const lines = [
        `Contrast ${Number(data.contrastRatio.toFixed(2))}:1. This text needs ${data.expectedContrastRatio ?? "4.5:1"}.`,
        `Text colour ${data.fgColor} on background ${data.bgColor}.`,
      ];
      if (data.fontSize) {
        lines.push(`Text size ${data.fontSize}${data.fontWeight ? `, weight ${data.fontWeight}` : ""}.`);
      }
      return lines;
    }
  }
  // Every entry in the three lists is a check that failed: axe lists `any`
  // only when none of them held, and `all` and `none` only the ones that broke.
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const check of [...(node.all ?? []), ...(node.none ?? []), ...(node.any ?? [])]) {
    const line = sentence(check.message ?? "");
    if (!line || seen.has(line)) continue;
    seen.add(line);
    lines.push(clip(line, MAX_LINE));
    if (lines.length === MAX_LINES) break;
  }
  return lines.length > 0 ? lines : undefined;
}

/** The element's whole opening tag, or nothing when the snippet was cut inside it. */
function openingTag(snippet: string): string | undefined {
  return /^<[a-zA-Z][^<>]*>/.exec(snippet.trim())?.[0];
}

/** `name="value"` as written in a tag, with its value; undefined when absent. */
function attribute(tag: string, name: string): { text: string; value: string } | undefined {
  const m = new RegExp(`\\s(${name})(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+)))?(?=[\\s>/])`, "i").exec(tag);
  if (!m) return undefined;
  return { text: m[0].trim(), value: m[2] ?? m[3] ?? m[4] ?? "" };
}

const tagName = (tag: string) => /^<([a-zA-Z][\w-]*)/.exec(tag)?.[1]?.toLowerCase() ?? "";

/* Rules that fail because an element has no name. `own` are the attributes
 * that could have named it on the element itself; `without` finishes the
 * sentence for the case where none of them is there. */
const NAME_RULES: Record<string, { own: string[]; without: string; pin: string }> = {
  "link-name": { own: ["aria-label", "aria-labelledby", "title"], without: "and the scan found no text inside the link", pin: "no name" },
  "button-name": { own: ["aria-label", "aria-labelledby", "title", "value"], without: "and the scan found no text inside the button", pin: "no name" },
  "input-button-name": { own: ["aria-label", "aria-labelledby", "title", "value"], without: "so the button has no name", pin: "no name" },
  "select-name": { own: ["aria-label", "aria-labelledby", "title"], without: "and the scan found no <label> tied to this field", pin: "no label" },
  label: { own: ["aria-label", "aria-labelledby", "title"], without: "and the scan found no <label> tied to this field", pin: "no label" },
  "image-alt": { own: ["alt", "aria-label", "aria-labelledby", "title"], without: "so the image has no text alternative", pin: "no alt" },
  "input-image-alt": { own: ["alt", "aria-label", "aria-labelledby", "title"], without: "so the image button has no name", pin: "no alt" },
  "area-alt": { own: ["alt", "aria-label", "aria-labelledby", "title"], without: "so this part of the image map has no name", pin: "no alt" },
  "role-img-alt": { own: ["aria-label", "aria-labelledby", "title"], without: "so the image has no text alternative", pin: "no name" },
  "svg-img-alt": { own: ["aria-label", "aria-labelledby", "title"], without: "and the scan found no <title> inside the graphic", pin: "no name" },
  "frame-title": { own: ["title", "aria-label", "aria-labelledby"], without: "so the frame has no name", pin: "no title" },
  "aria-command-name": { own: ["aria-label", "aria-labelledby", "title"], without: "and the scan found no text inside it", pin: "no name" },
  "aria-input-field-name": { own: ["aria-label", "aria-labelledby", "title"], without: "so the field has no name", pin: "no name" },
  "aria-toggle-field-name": { own: ["aria-label", "aria-labelledby", "title"], without: "and the scan found no text inside it", pin: "no name" },
  "aria-dialog-name": { own: ["aria-label", "aria-labelledby", "title"], without: "so the dialog has no name", pin: "no name" },
};

const list = (names: string[]) =>
  names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;

const CLICK_ATTRIBUTE = /\s(?:onclick|x-on:click[\w.:-]*|@click[\w.:-]*|v-on:click[\w.:-]*|ng-click|\(click\))\s*=\s*(?:"[^"]*"|'[^']*')/i;

/** What is wrong in the captured markup, and the short form for the picture. */
export function codeEvidence(
  finding: Pick<AccessibilityFinding, "ruleId" | "elementSnippet" | "measured">
): { codeNotes?: CodeNote[]; pin?: string } {
  const snippet = finding.elementSnippet?.trim();
  const rule = finding.ruleId;
  if (!snippet || !rule) return {};
  const tag = openingTag(snippet);
  if (!tag) return {};
  const notes: CodeNote[] = [];
  let pin: string | undefined;
  const add = (mark: string, note: string, short?: string) => {
    if (!mark || !snippet.includes(mark)) return;
    notes.push({ mark, note });
    pin ??= short;
  };

  const naming = NAME_RULES[rule];
  if (naming) {
    const present = naming.own.map((n) => attribute(tag, n)).filter((a) => a !== undefined);
    const empty = present.find((a) => a.value.trim() === "");
    if (present.length === 0) {
      add(tag, `No ${list(naming.own)} here, ${naming.without}.`, naming.pin);
    } else if (empty) {
      add(empty.text, `${/^[\w-]+/.exec(empty.text)?.[0] ?? "This attribute"} is empty, so it names nothing.`, naming.pin);
    }
    // A link or button whose only content is an unnamed picture.
    if (rule === "link-name" || rule === "button-name") {
      const inner = snippet.slice(tag.length);
      const img = /<img\b[^<>]*>/i.exec(inner)?.[0];
      if (img && !attribute(img, "alt") && !attribute(img, "aria-label")) {
        add(img, "The image inside has no alt attribute, so it gives no name either.");
      } else if (img && attribute(img, "alt")?.value.trim() === "") {
        add(img, 'The image inside has alt="", which tells screen readers to skip it.');
      }
    }
  }

  switch (rule) {
    case "color-contrast": {
      const line = finding.measured?.[0];
      const ratio = line ? /^Contrast ([\d.]+:1)/.exec(line)?.[1] : undefined;
      if (line && ratio) {
        const text = /^>\s*([^<>]*?)\s*</.exec(snippet.slice(tag.length - 1))?.[1];
        add(text || tag, line, `contrast ${ratio}`);
      }
      break;
    }
    case "html-has-lang":
      if (!attribute(tag, "lang")) add(tag, "No lang attribute, so a screen reader has to guess the language.", "no lang");
      break;
    case "aria-hidden-focus": {
      const hidden = attribute(tag, "aria-hidden");
      if (hidden) add(hidden.text, "Hidden from screen readers, yet the Tab key still stops on a control here.", "hidden but focusable");
      break;
    }
    case "meta-viewport": {
      const lock = /user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=\s*[\d.]+/i.exec(tag)?.[0];
      if (lock) add(lock, "This stops people from zooming the page.", "zoom blocked");
      break;
    }
    case "tabindex": {
      const tabindex = attribute(tag, "tabindex");
      if (tabindex && Number(tabindex.value) > 0) {
        add(tabindex.text, "A tabindex above 0 takes this out of the page's own keyboard order.", `tabindex ${tabindex.value}`);
      }
      break;
    }
    case "duplicate-id":
    case "duplicate-id-aria":
    case "duplicate-id-active": {
      const id = attribute(tag, "id");
      if (id) add(id.text, "Another element on the page has this same id.", "id used twice");
      break;
    }
    case "aria-roles": {
      const role = attribute(tag, "role");
      if (role) add(role.text, "ARIA does not accept this role value.", "role not valid");
      break;
    }
    case "aria-allowed-role": {
      const role = attribute(tag, "role");
      if (role) add(role.text, `This role is not allowed on <${tagName(tag)}>.`, "role not allowed");
      break;
    }
    case "empty-heading":
      add(tag, "A heading with no text a screen reader can read.", "empty heading");
      break;
    case "scrollable-region-focusable":
      if (!attribute(tag, "tabindex")) add(tag, "This area scrolls, and the Tab key cannot reach it to scroll it.", "no keyboard scroll");
      break;
    case "nested-interactive":
      add(tag, "A control with another control inside it.", "nested control");
      break;
    case "keyboard-mouse-only": {
      if (attribute(tag, "tabindex")) break;
      const click = CLICK_ATTRIBUTE.exec(tag)?.[0].trim();
      if (click) add(click, "Runs on a click. The element is not a button or a link and has no tabindex, so the Tab key passes it.", "mouse only");
      else add(tag, `A <${tagName(tag)}> that answers a click, with no tabindex, so the Tab key passes it.`, "mouse only");
      break;
    }
  }

  if (notes.length === 0) return {};
  return { codeNotes: notes.slice(0, MAX_LINES), ...(pin ? { pin } : {}) };
}

/** Adds the code notes to every finding that has markup to point at. */
export function withCodeEvidence<T extends AccessibilityFinding>(findings: T[]): T[] {
  return findings.map((f) => {
    const evidence = codeEvidence(f);
    return evidence.codeNotes ? { ...f, ...evidence } : f;
  });
}
