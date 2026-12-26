/**
 * Lists and headings that are there to the eye only. WCAG 1.3.1.
 *
 * Two things are looked for, both from the text as it is laid out:
 *   - three or more lines in a row that start with a typed bullet, or with
 *     numbers or letters that go up by one, and are in no list; and a
 *     bulleted list in the code whose own items carry typed numbers;
 *   - a short line, bold or larger than the text under it, that sits closer
 *     to that text than to what is above it, and is no heading.
 *
 * Neither is a fault by itself. Three lines of a dialogue start with a dash,
 * and a price is bold above its description. So these are the manual checks
 * `lists-typed` and `headings-visual`, and never findings.
 *
 * Read only, one pass over the page's text with a time limit. Text inside a
 * component's shadow root and inside a frame is not read.
 */

export interface TypedList {
  /** The block that holds the lines, or the first of them where each line
   *  is a block of its own, or the list in the code. */
  selector: string;
  kind: "bullets" | "numbers" | "letters" | "numbers-in-bullets";
  /** Lines in a row. */
  items: number;
  /** The first line, as the page wrote it. */
  first: string;
}

export interface VisualHeading {
  selector: string;
  text: string;
  bold: boolean;
  larger: boolean;
  sizePx: number;
  /** The size of the text under it. */
  bodySizePx: number;
}

export interface StructureSignals {
  typedLists: TypedList[];
  visualHeadings: VisualHeading[];
  /** How many of each there were. The lists above stop at twelve. */
  typedListCount: number;
  visualHeadingCount: number;
  /** The pass reached its time limit, so both counts are "at least". */
  truncated: boolean;
}

// Runs inside the browser page context: self-contained, no outer references.
export function collectStructureInPage(): StructureSignals {
  const MAX_NAMED = 12;
  const LIMIT_MS = 600;
  const started = performance.now();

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

  const result: StructureSignals = { typedLists: [], visualHeadings: [], typedListCount: 0, visualHeadingCount: 0, truncated: false };
  if (!document.body) return result;

  const SKIP = "script, style, noscript, template, code, pre, kbd, samp, textarea, select, svg, math, [contenteditable='true']";
  const HEADING = "h1, h2, h3, h4, h5, h6, [role='heading']";
  const LIST = "ul, ol, dl, menu, [role='list']";
  // Where a short bold line is something other than a heading, by its markup.
  const NOT_A_HEADING =
    "a, button, [role='button'], [role='link'], [role='tab'], [role='menuitem'], [role='option'], td, th, [role='cell'], [role='gridcell'], label, legend, summary, caption, figcaption, nav, [aria-hidden='true']";

  interface Segment {
    block: Element;
    nodes: Text[];
    lines: string;
    bold: boolean;
    sizePx: number;
    longest: number;
    heading: boolean;
    list: boolean;
  }

  const blockOf = new Map<Element, Element>();
  function block(el: Element): Element {
    const known = blockOf.get(el);
    if (known) return known;
    let node = el;
    while (node !== document.body && node.parentElement && /^(inline$|contents|ruby)/.test(getComputedStyle(node).display)) node = node.parentElement;
    blockOf.set(el, node);
    return node;
  }
  const shownBlock = new Map<Element, boolean>();
  function shown(el: Element): boolean {
    const known = shownBlock.get(el);
    if (known !== undefined) return known;
    const box = el.getBoundingClientRect();
    const yes = box.width >= 4 && box.height >= 4 && el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    shownBlock.set(el, yes);
    return yes;
  }

  // The page's text as a row of segments: one for each stretch of text in one
  // block, in the order of the code. A <br> is a line end inside a segment.
  const segments: Segment[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let seen = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (++seen % 100 === 0 && performance.now() - started > LIMIT_MS) {
      result.truncated = true;
      break;
    }
    const last = segments[segments.length - 1];
    if (node.nodeType === 1) {
      const el = node as Element;
      if (el.tagName === "BR" && last && last.block.contains(el)) last.lines += "\n";
      continue;
    }
    const parent = node.parentElement;
    const raw = node.textContent ?? "";
    if (!parent || !raw.trim() || parent.closest(SKIP)) continue;
    const el = block(parent);
    if (!shown(el)) continue;
    const cs = getComputedStyle(parent);
    const keepsLines = /^(pre|pre-line|pre-wrap|break-spaces)$/.test(cs.whiteSpace);
    const text = keepsLines ? raw : raw.replace(/\s+/g, " ");
    const bold = (parseInt(cs.fontWeight, 10) || 400) >= 600;
    const size = parseFloat(cs.fontSize) || 0;
    const letters = raw.trim().length;
    if (last && last.block === el) {
      last.nodes.push(node as Text);
      last.lines += text;
      last.bold = last.bold && bold;
      if (letters > last.longest) {
        last.longest = letters;
        last.sizePx = size;
      }
    } else {
      segments.push({
        block: el,
        nodes: [node as Text],
        lines: text,
        bold,
        sizePx: size,
        longest: letters,
        heading: parent.closest(HEADING) !== null,
        list: parent.closest(LIST) !== null,
      });
    }
  }

  const flat = (text: string) => text.replace(/\s+/g, " ").trim();
  const countWords = (text: string) => (text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’.-]*/gu) ?? []).length;

  // ---- Typed lists ----------------------------------------------------------

  type Mark = { kind: "bullets" | "numbers" | "letters"; sign: string; value: number };
  const MONTH = /^\d{1,2}\.\s*(jan|jän|feb|mär|mar|apr|mai|maj|jun|jul|aug|sep|okt|nov|dez|dec)/i;
  function markOf(line: string): Mark | null {
    const bullet = /^([•‣◦▪●·])\s*\S/.exec(line) ?? /^([-–*])\s+\S/.exec(line);
    if (bullet) return { kind: "bullets", sign: bullet[1], value: 0 };
    const number = /^(\d{1,3})([.)])\s+\S/.exec(line);
    // "1. Mai" is a date.
    if (number && !MONTH.test(line)) return { kind: "numbers", sign: number[2], value: Number(number[1]) };
    // "A. Smith" is a person, so a capital counts only before a bracket.
    const letter = /^([a-z])([.)])\s+\S/.exec(line) ?? /^([A-Z])(\))\s+\S/.exec(line);
    if (letter) return { kind: "letters", sign: letter[2], value: letter[1].toLowerCase().charCodeAt(0) - 96 };
    return null;
  }
  const follows = (a: Mark, b: Mark) => a.kind === b.kind && a.sign === b.sign && (a.kind === "bullets" || b.value === a.value + 1);

  function addList(list: Omit<TypedList, "selector">, el: Element): void {
    result.typedListCount += 1;
    if (result.typedLists.length < MAX_NAMED) result.typedLists.push({ selector: cssPath(el), ...list });
  }

  // A line's block, climbed out of wrappers that hold nothing else, so that
  // <div><p>• one</p></div><div><p>• two</p></div> are neighbours.
  function outer(el: Element): Element {
    let node = el;
    while (node.parentElement && node.parentElement !== document.body && node.parentElement.children.length === 1) node = node.parentElement;
    return node;
  }

  type Line = { block: Element; text: string; mark: Mark | null };
  const lines: Line[] = [];
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (s.heading || s.list) {
      lines.push({ block: s.block, text: "", mark: null });
      continue;
    }
    const text = flat(s.lines);
    const next = segments[i + 1];
    // A bullet or a number set in a box of its own, with its words beside it.
    if (/^([•‣◦▪●·–*-]|\d{1,3}[.)]|[a-z][.)])$/.test(text) && next && !next.heading && !next.list && next.block.parentElement === s.block.parentElement && s.block.parentElement) {
      const joined = `${text} ${flat(next.lines)}`;
      lines.push({ block: s.block.parentElement, text: joined, mark: markOf(joined) });
      i += 1;
      continue;
    }
    for (const line of s.lines.split("\n")) {
      const one = flat(line);
      if (one) lines.push({ block: s.block, text: one, mark: markOf(one) });
    }
  }
  for (let i = 0; i < lines.length; ) {
    const first = lines[i];
    if (!first.mark) {
      i += 1;
      continue;
    }
    let end = i + 1;
    while (
      end < lines.length &&
      lines[end].mark &&
      follows(lines[end - 1].mark!, lines[end].mark!) &&
      (lines[end].block === lines[end - 1].block || outer(lines[end].block).parentElement === outer(lines[end - 1].block).parentElement)
    ) end += 1;
    if (end - i >= 3) addList({ kind: first.mark.kind, items: end - i, first: first.text.slice(0, 80) }, first.block);
    i = end;
  }

  // A list with bullets in the code, whose items carry the numbers as text.
  for (const ul of Array.from(document.querySelectorAll("ul"))) {
    if (performance.now() - started > LIMIT_MS) {
      result.truncated = true;
      break;
    }
    if (ul.closest(SKIP) || /^(presentation|none|tablist|menu|menubar)$/i.test(ul.getAttribute("role") ?? "") || !shown(ul)) continue;
    const items = Array.from(ul.children).filter((c) => c.tagName === "LI").map((li) => flat(li.textContent ?? "").slice(0, 80));
    let run = 0;
    let longest = 0;
    let from = 0;
    let previous: Mark | null = null;
    items.forEach((text, i) => {
      const mark = markOf(text);
      const numbered = mark && mark.kind === "numbers" ? mark : null;
      run = !numbered ? 0 : previous && follows(previous, numbered) ? run + 1 : 1;
      if (run > longest) {
        longest = run;
        from = i - run + 1;
      }
      previous = numbered;
    });
    if (longest >= 3) addList({ kind: "numbers-in-bullets", items: longest, first: items[from] }, ul);
  }

  // ---- Lines that look like headings ----------------------------------------

  const box = (s: Segment) => {
    const range = document.createRange();
    range.setStartBefore(s.nodes[0]);
    range.setEndAfter(s.nodes[s.nodes.length - 1]);
    return range.getBoundingClientRect();
  };
  const across = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0;

  for (let i = 0; i + 1 < segments.length; i++) {
    if (performance.now() - started > LIMIT_MS) {
      result.truncated = true;
      break;
    }
    const s = segments[i];
    const body = segments[i + 1];
    if (s.heading || s.list || body.heading) continue;
    const text = flat(s.lines);
    const letters = (text.match(/\p{L}/gu) ?? []).length;
    // A question can be a heading, so a question mark is let through.
    if (!text || /\n\s*\S/.test(s.lines) || countWords(text) > 11 || /[.,;:!…]["'”’»)]*$/.test(text)) continue;
    if (letters < 3 || letters < text.replace(/\s/g, "").length / 2 || markOf(text)?.kind === "bullets") continue;
    if (countWords(flat(body.lines)) < 8) continue;
    const bold = s.bold && !body.bold;
    const larger = s.sizePx >= body.sizePx * 1.2;
    if (!bold && !larger) continue;

    // The element that holds these words and nothing else.
    const parent = s.nodes[0].parentElement;
    let holder: Element = s.block;
    if (flat(s.block.textContent ?? "") !== text && parent) {
      holder = parent;
      while (holder.parentElement && holder.parentElement !== s.block && flat(holder.parentElement.textContent ?? "") === text) holder = holder.parentElement;
      if (holder === s.block || flat(holder.textContent ?? "") !== text) continue;
    }
    if (holder.closest(NOT_A_HEADING) || holder.querySelector("a, button, input, select, textarea, label")) continue;

    // Right above its text, and no nearer to what is over it: a name set
    // under a quotation belongs to that quotation.
    const mine = box(s);
    const under = box(body);
    const gap = under.top - mine.bottom;
    if (!across(mine, under) || gap < -4 || gap > Math.max(48, s.sizePx * 3)) continue;
    const above = i > 0 ? box(segments[i - 1]) : null;
    if (above && across(mine, above)) {
      const over = mine.top - above.bottom;
      if (over >= -4 && over < gap - 2) continue;
    }

    result.visualHeadingCount += 1;
    if (result.visualHeadings.length < MAX_NAMED) {
      result.visualHeadings.push({
        selector: cssPath(holder),
        text: text.slice(0, 120),
        bold,
        larger,
        sizePx: Math.round(s.sizePx * 10) / 10,
        bodySizePx: Math.round(body.sizePx * 10) / 10,
      });
    }
  }
  return result;
}
