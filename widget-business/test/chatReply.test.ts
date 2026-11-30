import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement, Fragment } from "react";
import { renderReply } from "../src/components/ScanChat";

/**
 * The reply as the model writes it, as the reader sees it. Seen on
 * production: a sentence followed by a list in the same paragraph ran the
 * items inline with their hyphens, and `<h1>` arrived with its backticks.
 */
const html = (text: string) => renderToStaticMarkup(createElement(Fragment, null, renderReply(text)));

describe("renderReply", () => {
  it("turns a sentence followed by items into a paragraph and a list", () => {
    const out = html('Start with these three:\n- "No main heading"\n- "Links say only read more"\n- "Nothing marks the main content"');
    expect(out).toBe(
      // The straight marks the model writes are set as quotation marks.
      '<p>Start with these three:</p><ul><li>\u2018No main heading\u2019</li><li>\u2018Links say only read more\u2019</li><li>\u2018Nothing marks the main content\u2019</li></ul>'
    );
  });

  it("keeps a sentence after a list as its own paragraph", () => {
    expect(html("Two things:\n- one\n- two\nThen rescan.")).toBe("<p>Two things:</p><ul><li>one</li><li>two</li></ul><p>Then rescan.</p>");
  });

  it("shows code without its backticks, and escaped, never parsed", () => {
    expect(html("Add one `<h1>` near the top.")).toBe("<p>Add one <code>&lt;h1&gt;</code> near the top.</p>");
  });

  it("keeps bold, and does not take a bold line for a list item", () => {
    expect(html("**Fix first** findings come first.")).toBe("<p><strong>Fix first</strong> findings come first.</p>");
  });

  // Jokker has no italic: single-star emphasis is set plain, stars dropped.
  it("drops single-star emphasis marks and keeps the words", () => {
    expect(html("*Note: under Article 14 you must.*")).toBe("<p>Note: under Article 14 you must.</p>");
    expect(html("Rate 2*3*4 stays as typed.")).toBe("<p>Rate 2*3*4 stays as typed.</p>");
  });

  it("splits paragraphs on blank lines", () => {
    expect(html("One.\n\nTwo.")).toBe("<p>One.</p><p>Two.</p>");
  });

  // The assistant now writes fixes. A fenced block arrived as backticks and
  // its blank lines split it into paragraphs.
  it("draws a fenced code block whole, blank lines and all, escaped", () => {
    const out = html('Replace the div:\n\n```html\n<button type="button">\n\n  Menu\n</button>\n```\n\nThen test with Tab.');
    expect(out).toBe(
      '<p>Replace the div:</p><div class="a11y-chat-copy"><div class="a11y-chat-copy-bar"><button type="button" class="a11y-btn a11y-btn-ghost a11y-btn-md a11y-chat-copy-btn">Copy<svg viewBox="0 0 32 32" width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false" class="a11y-icon"><path d="M28,10V28H10V10H28m0-2H10a2,2,0,0,0-2,2V28a2,2,0,0,0,2,2H28a2,2,0,0,0,2-2V10a2,2,0,0,0-2-2Z"></path><path d="M4,18H2V4A2,2,0,0,1,4,2H18V4H4Z"></path></svg></button></div><pre class="a11y-chat-pre"><code>&lt;button type=&quot;button&quot;&gt;\n\n  Menu\n&lt;/button&gt;</code></pre><span class="a11y-sr-only" role="status"></span></div><p>Then test with Tab.</p>'
    );
  });

  it("draws a block still streaming in as code up to the end", () => {
    expect(html("Like this:\n```css\n:focus-visible {\n  outline: 2px solid")).toBe(
      '<p>Like this:</p><div class="a11y-chat-copy"><div class="a11y-chat-copy-bar"><button type="button" class="a11y-btn a11y-btn-ghost a11y-btn-md a11y-chat-copy-btn">Copy<svg viewBox="0 0 32 32" width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false" class="a11y-icon"><path d="M28,10V28H10V10H28m0-2H10a2,2,0,0,0-2,2V28a2,2,0,0,0,2,2H28a2,2,0,0,0,2-2V10a2,2,0,0,0-2-2Z"></path><path d="M4,18H2V4A2,2,0,0,1,4,2H18V4H4Z"></path></svg></button></div><pre class="a11y-chat-pre"><code>:focus-visible {\n  outline: 2px solid</code></pre><span class="a11y-sr-only" role="status"></span></div>'
    );
  });

  it("does not take list-like lines inside code for a list", () => {
    expect(html("```js\n- not a bullet\n1. not a step\n```")).toBe(
      '<div class="a11y-chat-copy"><div class="a11y-chat-copy-bar"><button type="button" class="a11y-btn a11y-btn-ghost a11y-btn-md a11y-chat-copy-btn">Copy<svg viewBox="0 0 32 32" width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false" class="a11y-icon"><path d="M28,10V28H10V10H28m0-2H10a2,2,0,0,0-2,2V28a2,2,0,0,0,2,2H28a2,2,0,0,0,2-2V10a2,2,0,0,0-2-2Z"></path><path d="M4,18H2V4A2,2,0,0,1,4,2H18V4H4Z"></path></svg></button></div><pre class="a11y-chat-pre"><code>- not a bullet\n1. not a step</code></pre><span class="a11y-sr-only" role="status"></span></div>'
    );
  });

  it("numbers steps, and keeps counting after a code block", () => {
    expect(html("1. Open the page\n2. Press Tab\n\n```html\n<a>\n```\n\n3. Check the outline")).toBe(
      '<ol role="list"><li>Open the page</li><li>Press Tab</li></ol><div class="a11y-chat-copy"><div class="a11y-chat-copy-bar"><button type="button" class="a11y-btn a11y-btn-ghost a11y-btn-md a11y-chat-copy-btn">Copy<svg viewBox="0 0 32 32" width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false" class="a11y-icon"><path d="M28,10V28H10V10H28m0-2H10a2,2,0,0,0-2,2V28a2,2,0,0,0,2,2H28a2,2,0,0,0,2-2V10a2,2,0,0,0-2-2Z"></path><path d="M4,18H2V4A2,2,0,0,1,4,2H18V4H4Z"></path></svg></button></div><pre class="a11y-chat-pre"><code>&lt;a&gt;</code></pre><span class="a11y-sr-only" role="status"></span></div><ol role="list" start="3"><li>Check the outline</li></ol>'
    );
  });

  it("does not read a decimal at the start of a line as a step", () => {
    expect(html("4.5 to 1 is the bar.")).toBe("<p>4.5 to 1 is the bar.</p>");
  });

  it("links an http address, says it opens a new tab, and leaves the full stop out", () => {
    const out = html("See [the guidance](https://www.w3.org/WAI/WCAG21/quickref/) or https://example.com/a.");
    expect(out).toContain('<a href="https://www.w3.org/WAI/WCAG21/quickref/" target="_blank" rel="noopener noreferrer">the guidance<span class="a11y-sr-only"> (opens in a new tab)</span></a>');
    expect(out).toContain('<a href="https://example.com/a" target="_blank" rel="noopener noreferrer">https://example.com/a<span');
    expect(out).toMatch(/<\/a>\.<\/p>$/);
  });

  // Text from a model never becomes a script link.
  it("never links anything but http and https", () => {
    const out = html("[click](javascript:alert(1)) and [x](data:text/html,hi)");
    expect(out).not.toContain("<a");
    expect(out).not.toContain("href");
  });

  it("shows a heading the model wrote anyway as a bold line, not hashes", () => {
    expect(html("## What to fix\nThe menu.")).toBe("<p><strong>What to fix</strong></p><p>The menu.</p>");
  });
});

/**
 * A reply still arriving: each chunk fades in from where it began. The
 * mark rides through the parsing as a private-use character and must
 * never reach the page, change what a line is, or break a code block.
 */
describe("renderReply test plans", () => {
  const plan = "Test these by hand:\n\n1. **Keyboard only.** Tab through the page.\n2. **Zoom.** Set 200%.\n3. **Forms.** Submit one empty.";
  it("draws a numbered test plan as one tile per step", () => {
    const out = html(plan);
    expect(out).toContain('class="a11y-chat-plan"');
    expect(out.match(/class="a11y-chat-plan-step"/g)).toHaveLength(3);
    expect(out).toContain('<strong class="a11y-chat-plan-title">Keyboard only</strong>');
    expect(out).toContain('<span class="a11y-chat-plan-no">2</span>');
  });
  it("takes an instruction indented under its step's name", () => {
    const out = html("1. **Keyboard only**\n   Tab through the page.\n2. **Zoom**\n   Set 200%.");
    expect(out.match(/class="a11y-chat-plan-step"/g)).toHaveLength(2);
    expect(out).toContain("Tab through the page.");
  });
  it("leaves a plain numbered list a list", () => {
    const out = html("1. Open the page.\n2. Press Tab.");
    expect(out).not.toContain("a11y-chat-plan");
    expect(out).toContain("<ol role=\"list\">");
  });
});

describe("renderReply while streaming", () => {
  const streamed = (text: string, at: number[]) =>
    renderToStaticMarkup(createElement(Fragment, null, renderReply(text, at.map((a) => ({ at: a, t: 0 })))));

  it("wraps each chunk after its mark, typeset, and keeps the words whole", () => {
    expect(streamed('Say "hi" there', [0, 4, 9])).toBe(
      '<p><span class="a11y-chat-new">Say </span><span class="a11y-chat-new">‘hi’ </span><span class="a11y-chat-new">there</span></p>'
    );
  });

  it("moves a mark off a list marker and a fence line, so the line keeps its kind", () => {
    expect(streamed("One:\n- two\n- three", [5, 15])).toBe(
      '<p>One:</p><ul><li><span class="a11y-chat-new">two</span></li><li>th<span class="a11y-chat-new">ree</span></li></ul>'
    );
    expect(streamed("```\nlet a\n```", [0, 6])).toBe(
      '<div class="a11y-chat-copy"><div class="a11y-chat-copy-bar"><button type="button" class="a11y-btn a11y-btn-ghost a11y-btn-md a11y-chat-copy-btn">Copy<svg viewBox="0 0 32 32" width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false" class="a11y-icon"><path d="M28,10V28H10V10H28m0-2H10a2,2,0,0,0-2,2V28a2,2,0,0,0,2,2H28a2,2,0,0,0,2-2V10a2,2,0,0,0-2-2Z"></path><path d="M4,18H2V4A2,2,0,0,1,4,2H18V4H4Z"></path></svg></button></div><pre class="a11y-chat-pre"><code><span class="a11y-chat-new">le</span><span class="a11y-chat-new">t a</span></code></pre><span class="a11y-sr-only" role="status"></span></div>'
    );
  });

  it("never lets a mark through to a link, bold or code", () => {
    const out = streamed("See **this** and `x` at https://a.example/p", [6, 17, 33, 40]);
    expect(out).not.toMatch(/[-]/);
    expect(out).toContain('href="https://a.example/p"');
    expect(out).toMatch(/<strong>(<span[^>]*>)?this(<\/span>)?<\/strong>/);
  });
});
