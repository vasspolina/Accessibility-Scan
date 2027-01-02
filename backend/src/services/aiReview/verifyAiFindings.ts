import type { AccessibilityFinding } from "../../types/report.js";
import type { PageReviewContext } from "../contextExtraction/extractContext.js";
import { contradictionFor, type MeasuredPage } from "./contradictedClaims.js";

/**
 * Holds every AI finding to what the page itself says.
 *
 * The prompt asks the model to use only the selectors it was given and to
 * report only what it can point to. A prompt is a request. On
 * bundesregierung.de the review reported "Checkbox hit areas are small" and
 * gave the selector of a button, so the report outlined "Auswahl bestätigen"
 * as its picture of a checkbox.
 *
 * Five checks, all in code. A finding that fails one is dropped, not reworded:
 *
 * 1. Its selector names something the scan listed, or something round it.
 * 2. Where its title names a kind of element, that kind is there.
 * 3. The words it quotes from the page are on the page.
 * 4. It is not a guess at a size, a gap or how noticeable a thing is. Sizes
 *    and gaps are measured by the phone pass; "easy to miss" is an opinion.
 * 5. It does not say something is missing that the scan measured as present
 *    (contradictedClaims.ts).
 */

type Kind = "image" | "heading" | "link" | "button" | "checkbox" | "radio" | "field" | "media";

const KIND_WORDS: Array<[Kind, RegExp]> = [
  ["checkbox", /\bcheck ?box(es)?\b/i],
  ["radio", /\bradio buttons?\b/i],
  ["image", /\b(images?|photos?|pictures?|logos?|illustrations?|alt text)\b/i],
  ["heading", /\bheadings?\b/i],
  ["media", /\b(videos?|audio)\b/i],
  ["field", /\b(fields?|inputs?|text ?box(es)?)\b/i],
  ["button", /\bbuttons?\b/i],
  ["link", /\blinks?\b/i],
];

const SIZE_OR_NOTICE =
  /\b((hit|tap|touch|click)[- ]?(areas?|targets?)|(tightly|closely) (packed|spaced|stacked)|(close|crowded|packed|cramped) together|(easy to (miss|overlook))|((hard|difficult) to (spot|notice|see|find)))\b/i;

/** Words a screen reader says about any page: quoted as speech, not as page text. */
const SPOKEN = new Set([
  "button", "link", "image", "graphic", "heading", "navigation", "menu", "checkbox", "check box",
  "radio button", "edit", "text field", "list", "dialog", "blank", "banner", "main", "region", "unlabelled",
]);

/** A sentence that quotes words to say they are absent, or to suggest them. */
const NOT_A_QUOTATION = /\b(no|not|without|missing|lacks?|never|instead|such as|like|should|could|would|rather)\b/i;

const normalise = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[\u2018\u2019\u201a]/g, "'")
    .replace(/[\u201c\u201d\u201e\u00ab\u00bb]/g, '"')
    .replace(/\u00ad/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();

/** Every string held anywhere in a value, so quotes are looked up in the page's
 *  own words and not in escaped JSON. */
function stringsIn(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) stringsIn(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) stringsIn(v, out);
  return out;
}

export function pageWords(...sources: unknown[]): string {
  return normalise(sources.flatMap((s) => stringsIn(s)).join(" \n "));
}

export function quotedPhrases(text: string): string[] {
  const phrases: string[] = [];
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    if (NOT_A_QUOTATION.test(sentence)) continue;
    const s = sentence.replace(/[\u201c\u201d\u201e]/g, '"').replace(/[\u2018\u2019]/g, "'");
    for (const m of s.matchAll(/"([^"]{3,120})"|(?<![\p{L}\p{N}])'([^']{3,120})'(?![\p{L}\p{N}])/gu)) {
      phrases.push((m[1] ?? m[2])!);
    }
  }
  return phrases;
}

function isOnPage(phrase: string, words: string): boolean {
  // An ellipsis marks a cut, so each side of it is looked up on its own.
  return normalise(phrase)
    .split(/\u2026|\.\.\./)
    .map((p) => p.replace(/^[\s.,;:!?]+|[\s.,;:!?]+$/g, ""))
    .filter((p) => p.length > 2)
    .every((p) => SPOKEN.has(p) || words.includes(p));
}

const holds = (outer: string, inner: string) =>
  outer === inner || (inner.startsWith(outer) && /^\s*[>\s]/.test(inner.slice(outer.length)));

function listedElements(context: PageReviewContext): Array<{ selector: string; kind?: Kind }> {
  const out: Array<{ selector: string; kind?: Kind }> = [];
  for (const h of context.headingTree) out.push({ selector: h.selector, kind: "heading" });
  for (const i of context.images) out.push({ selector: i.selector, kind: "image" });
  for (const l of context.landmarks) out.push({ selector: l.selector });
  for (const e of context.interactiveElements) {
    out.push({ selector: e.selector, kind: e.type === "a" || e.type === "link" ? "link" : "button" });
  }
  for (const form of context.forms) {
    out.push({ selector: form.selector });
    for (const f of form.fields) {
      out.push({ selector: f.selector, kind: f.type === "checkbox" ? "checkbox" : f.type === "radio" ? "radio" : "field" });
    }
    for (const e of form.errorMessages) out.push({ selector: e.selector });
  }
  // The submit test writes its own path to a form, which can differ from the
  // one above.
  for (const f of context.messagesAfterEmptySubmit ?? []) out.push({ selector: f.form });
  for (const a of context.animatedElements) {
    out.push({ selector: a.selector, ...(a.isAutoplayMedia ? { kind: "media" as const } : {}) });
  }
  for (const s of context.focusOrderSample) out.push({ selector: s });
  for (const s of context.automatedFindingsSummary.coveredSelectors) out.push({ selector: s });
  return out;
}

export type Rejection = "selector" | "kind" | "quote" | "opinion" | "contradicted";

export function rejectionFor(
  finding: Pick<AccessibilityFinding, "selector" | "title" | "description">,
  context: PageReviewContext,
  words: string
): Rejection | null {
  const title = finding.title ?? "";
  if (SIZE_OR_NOTICE.test(title)) return "opinion";

  const selector = finding.selector.trim();
  const wholePage = selector === "body" || selector === "html";
  if (!wholePage) {
    const near = listedElements(context).filter((e) => holds(selector, e.selector) || holds(e.selector, selector));
    if (near.length === 0) return "selector";
    // Judged on the element itself and what it holds. An element the scan
    // lists with no kind (a landmark, a covered selector) proves nothing
    // either way, so it is left alone.
    const kinds = new Set(near.filter((e) => holds(selector, e.selector)).map((e) => e.kind).filter(Boolean));
    const named = KIND_WORDS.filter(([, re]) => re.test(title)).map(([k]) => k);
    if (kinds.size > 0 && named.length > 0 && !named.some((k) => kinds.has(k))) return "kind";
  }

  for (const phrase of quotedPhrases(`${title}. ${finding.description}`)) {
    if (!isOnPage(phrase, words)) return "quote";
  }
  return null;
}

export function dropUnverifiedAiFindings(
  findings: AccessibilityFinding[],
  context: PageReviewContext,
  words: string,
  /** What the scan measured. Without it the fifth check is not made. */
  page?: MeasuredPage
): { kept: AccessibilityFinding[]; dropped: Array<{ title: string; why: Rejection; claim?: string }> } {
  const kept: AccessibilityFinding[] = [];
  const dropped: Array<{ title: string; why: Rejection; claim?: string }> = [];
  for (const f of findings) {
    const why = f.source === "ai-review" ? rejectionFor(f, context, words) : null;
    const claim = f.source === "ai-review" && !why && page ? contradictionFor(f, page) : null;
    if (why) dropped.push({ title: f.title ?? "", why });
    else if (claim) dropped.push({ title: f.title ?? "", why: "contradicted", claim });
    else kept.push(f);
  }
  return { kept, dropped };
}
