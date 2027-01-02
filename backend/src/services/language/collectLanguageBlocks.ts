/**
 * The passages of a page and the language the code gives each one: what
 * languageQuestions.ts compares. Read only, one pass over the page's text.
 *
 * A passage is the text of one block (a paragraph, a list item, a cell). A
 * piece inside it that carries its own `lang`, or is set as a quotation or in
 * italics, is a passage of its own: that is where another language usually
 * sits, and its words would make the paragraph round it read as mixed.
 *
 * Left out: code, form fields, what is hidden, and what is hidden from
 * screen readers, since pronunciation is what `lang` is for. Text inside a
 * component's shadow root and inside a frame is not read.
 */

export interface LanguageBlock {
  /** Empty for a passage reached after the time for selectors ran out. */
  selector: string;
  /** The first 400 characters or so. */
  text: string;
  /** Words in the whole passage. */
  words: number;
  /** The nearest `lang`, as written. Null when nothing round it has one. */
  lang: string | null;
  /** The nearest `lang` is the page's own, on the html element. */
  fromPage: boolean;
}

// Runs inside the browser page context: self-contained, no outer references.
export function collectLanguageBlocksInPage(): LanguageBlock[] {
  const MAX_BLOCKS = 300;
  const MIN_WORDS = 8;
  const MAX_CHARS = 400;
  const started = performance.now();
  const READ_MS = 400;
  const ALL_MS = 800;

  function cssPath(el: Element): string {
    if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length < 2) return `#${CSS.escape(el.id)}`;
    const parts: string[] = [];
    let node: Element | null = el;
    while (node && node.nodeType === 1 && (parts.length < 6 || document.querySelectorAll(parts.join(" > ")).length > 1)) {
      let selector = node.tagName.toLowerCase();
      const currentTag = node.tagName;
      const parent: Element | null = node.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((c: Element) => c.tagName === currentTag);
        if (siblings.length > 1) selector += `:nth-of-type(${siblings.indexOf(node) + 1})`;
      }
      parts.unshift(selector);
      node = parent;
    }
    return parts.join(" > ");
  }

  if (!document.body) return [];
  const SKIP =
    "script, style, noscript, template, code, pre, kbd, samp, var, textarea, select, svg, math, [aria-hidden='true'], [contenteditable='true']";
  const PIECE = "q, cite, em, i, [lang]";
  const unitOf = new Map<Element, Element>();
  function unit(el: Element): Element {
    const known = unitOf.get(el);
    if (known) return known;
    let node: Element = el;
    while (node !== document.body && node.parentElement) {
      if (node.matches(PIECE)) break;
      if (!/^(inline|contents|ruby)/.test(getComputedStyle(node).display)) break;
      node = node.parentElement;
    }
    unitOf.set(el, node);
    return node;
  }

  const texts = new Map<Element, string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let seen = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (++seen % 50 === 0 && performance.now() - started > READ_MS) break;
    const raw = node.textContent ?? "";
    const parent = node.parentElement;
    if (!parent || !raw.trim() || parent.closest(SKIP)) continue;
    const el = unit(parent);
    // A line break is the only thing that parts two words with no space.
    const before = node.previousSibling;
    const broken = before instanceof Element && before.tagName === "BR";
    texts.set(el, (texts.get(el) ?? "") + (broken ? " " : "") + raw);
  }

  const out: LanguageBlock[] = [];
  for (const [el, raw] of texts) {
    if (out.length >= MAX_BLOCKS) break;
    const text = raw.replace(/\s+/g, " ").trim();
    const words = (text.match(/[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu) ?? []).length;
    if (words < MIN_WORDS) continue;
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 4 || box.height < 4) continue;
    const holder = el.closest("[lang]");
    const cut = text.length > MAX_CHARS ? text.slice(0, MAX_CHARS).replace(/\s+\S*$/, "") : text;
    out.push({
      selector: performance.now() - started < ALL_MS ? cssPath(el) : "",
      text: cut,
      words,
      lang: holder ? holder.getAttribute("lang") : null,
      fromPage: holder === document.documentElement,
    });
  }
  return out;
}
