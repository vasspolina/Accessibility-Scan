import { detectLanguage, type DetectedLanguage } from "./detectLanguage.js";
import type { LanguageBlock } from "./collectLanguageBlocks.js";

/**
 * Where the words of a page look like a different language from the one its
 * code gives them. WCAG 3.1.1 for the page, 3.1.2 for a passage.
 *
 * Questions for a person, never findings. A title, a quotation left in its
 * own language on purpose and a page half translated all look the same from
 * here, and the detector is a word count.
 *
 * No `lang` at all is a finding already (axe's html-has-lang), and a `lang`
 * that is not a language code is another, so neither is asked about here.
 */

export interface LanguageQuestions {
  page?: { declared: string; attribute: string; detected: DetectedLanguage; words: number; matching: number };
  parts: Array<{ selector: string; text: string; declared: string; attribute: string; detected: DetectedLanguage }>;
}

/** Fewer words than this do not show what a whole page is written in. */
const PAGE_MIN_WORDS = 60;

/** Declared languages whose everyday words are close to one of the seven. A
 *  passage of Catalan that reads as Spanish is the detector's limit and not
 *  the page's mistake. */
const TOO_CLOSE: ReadonlyArray<[declared: ReadonlySet<string>, detected: ReadonlySet<DetectedLanguage>]> = [
  [new Set(["ca", "gl", "oc", "ast", "an", "ext", "lad", "mwl"]), new Set(["es", "pt", "fr", "it"])],
  [new Set(["af", "fy", "nds", "lb", "gsw", "als", "li", "vls", "bar", "ksh", "yi"]), new Set(["nl", "de"])],
  [new Set(["co", "sc", "scn", "nap", "lmo", "vec", "fur", "pms", "lij", "rm", "wa", "frp", "la"]), new Set(["it", "fr", "es", "pt"])],
  [new Set(["sco"]), new Set(["en"])],
];

/** "en-GB" is "en". Null for a value that is no language code. */
export function baseLanguage(attribute: string | null): string | null {
  const base = (attribute ?? "").trim().toLowerCase().split(/[-_]/)[0];
  return /^[a-z]{2,3}$/.test(base) && base !== "und" && base !== "zxx" && base !== "mul" ? base : null;
}

function differs(declared: string, detected: DetectedLanguage): boolean {
  return declared !== detected && !TOO_CLOSE.some(([from, to]) => from.has(declared) && to.has(detected));
}

export function languageQuestions(blocks: readonly LanguageBlock[]): LanguageQuestions {
  const read = blocks.flatMap((b) => {
    const declared = baseLanguage(b.lang);
    return declared ? [{ ...b, declared, attribute: (b.lang ?? "").trim(), detected: detectLanguage(b.text) }] : [];
  });

  let page: LanguageQuestions["page"];
  const own = read.filter((b) => b.fromPage);
  const total = own.reduce((n, b) => n + b.words, 0);
  if (total >= PAGE_MIN_WORDS) {
    const byLanguage = new Map<DetectedLanguage, number>();
    for (const b of own) if (b.detected) byLanguage.set(b.detected, (byLanguage.get(b.detected) ?? 0) + b.words);
    const [top] = [...byLanguage].sort((a, b) => b[1] - a[1]);
    const { declared, attribute } = own[0];
    const asDeclared = byLanguage.get(declared as DetectedLanguage) ?? 0;
    if (top && differs(declared, top[0]) && top[1] >= total * 0.6 && asDeclared <= total * 0.1) {
      page = { declared, attribute, detected: top[0], words: total, matching: top[1] };
    }
  }

  // Where the page itself is marked wrongly, its own paragraphs are that one
  // question and not forty more.
  const parts = read.flatMap((b) =>
    b.selector && b.detected && differs(b.declared, b.detected) && !(page && b.fromPage && b.detected === page.detected)
      ? [{ selector: b.selector, text: b.text, declared: b.declared, attribute: b.attribute, detected: b.detected }]
      : []
  );
  return { ...(page ? { page } : {}), parts };
}
