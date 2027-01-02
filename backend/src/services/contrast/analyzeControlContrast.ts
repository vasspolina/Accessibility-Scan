import { contrastRatio, parseColour, type Rgb } from "./suggestAccessibleColour.js";
import { alphaOf, composite } from "../keyboard/analyzeKeyboard.js";
import { randomUUID } from "node:crypto";
import type { AccessibilityFinding } from "../../types/report.js";

// 1.4.11 Non-text Contrast, for the criterion's actual subject.
//
// This row was declared "automated" while the only measurement behind it was
// the focus ring: button and input borders, checkbox and toggle indicators —
// the things the criterion is about — were never read, and the report printed
// "Are buttons and icons dark enough to make out?" over a pass.
//
// Deliberately scoped to what a measurement can prove. A control whose border
// is PRESENT but too faint against the surface it sits on is a measured
// failure of the indicator the designer plainly intended. A control with no
// border at all is NOT judged: 1.4.11 only requires a visual boundary when
// one is needed to identify the control, and whether the label alone
// identifies it is a judgement this scan must not fake. Same standard the
// registry sets elsewhere — only claim what the firing proves.
//
// The rule followed for buttons is the "Boundaries" section of W3C's
// Understanding page for 1.4.11 (read 25 December 2026): a control with
// visible content, text or an icon, that shows people it is there needs no
// border, so the contrast rule does not apply to a border it happens to have.
// A labelled button with a pale outline is therefore correct, and only a
// button with nothing in it is judged. A text field is the page's opposite
// case: where a border is what marks the field, that border needs 3:1.

export interface ControlBoundarySample {
  selector: string;
  snippet: string;
  tag: string;
  borderColor: string;
  borderWidth: number;
  backgroundColor: string;
  /** The control's own fill is a gradient or a picture, so it has no one
   *  colour to compare with. */
  fillHasImage: boolean;
  /** Ancestor backgrounds behind the border, nearest first, down to the first
   *  opaque one. Fully transparent ones are left out. */
  surfaceStack: string[];
  /** A gradient or picture sits in that stack before anything opaque. */
  surfaceHasImage: boolean;
  /** Something in the button itself shows it is there: words or an icon.
   *  Always false for a text field, a list or a native checkbox. */
  showsContent: boolean;
  disabled: boolean;
}

export interface ControlBoundaries {
  samples: ControlBoundarySample[];
  /** More bordered controls were on the page than are read. */
  limitReached: boolean;
}

/** Runs inside the browser page context via page.evaluate — must be fully
 *  self-contained (no closures over outer scope). It goes through
 *  toBrowserScript in renderPage.ts, which is what lets it name its helpers. */
export function collectControlBoundariesInPage(): ControlBoundaries {
  const SELECTOR =
    'button, input:not([type="hidden"]), select, textarea, [role="button"], [role="checkbox"], [role="switch"], [role="radio"]';
  const MAX = 40;

  // Is there anything to see in the button itself? Words count only where
  // they are drawn: a name kept for screen readers in a 1px box, or moved off
  // the button, shows a sighted person nothing.
  const showsContent = (el: Element): boolean => {
    const tag = el.tagName.toLowerCase();
    if (tag === "select" || tag === "textarea") return false;
    if (tag === "input") {
      const input = el as HTMLInputElement;
      if (input.type === "image") return true;
      if (input.type !== "button" && input.type !== "submit" && input.type !== "reset") return false;
      // Submit and reset carry the browser's own word when no value is set.
      if (input.type !== "button" && !input.hasAttribute("value")) return true;
      return input.value.trim() !== "";
    }
    // On a custom checkbox, radio or switch the border is the box itself. A
    // tick inside says it is on, not what it is, so only words count there.
    const isToggle = /^(checkbox|radio|switch)$/.test(el.getAttribute("role") ?? "");
    const glyph = isToggle ? /[\p{L}\p{N}]/u : /\S/;
    const box = el.getBoundingClientRect();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let text: Node | null;
    while ((text = walker.nextNode())) {
      if (!glyph.test((text as Text).data)) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const drawn = Array.from(range.getClientRects()).some(
        (r) =>
          r.width > 2 && r.height > 2 &&
          r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom
      );
      if (!drawn) continue;
      let hidden = false;
      let up: Element | null = text.parentElement;
      while (up && !hidden) {
        const us = getComputedStyle(up);
        const ur = up.getBoundingClientRect();
        hidden =
          us.visibility !== "visible" ||
          parseFloat(us.opacity) === 0 ||
          (us.display !== "contents" && ur.width <= 2 && ur.height <= 2) ||
          (us.clip !== "auto" && /rect\(\s*0/.test(us.clip)) ||
          /inset\(\s*(50|100)%/.test(us.clipPath);
        up = up === el ? null : up.parentElement;
      }
      if (!hidden) return true;
    }
    if (isToggle) return false;
    // An icon comes as an svg, a picture, bars drawn on empty spans, a font
    // glyph on a pseudo-element or a background picture. Any of them may be
    // what identifies the button, so any of them stops the claim.
    if (el.shadowRoot) return true;
    if (/url\(/.test(getComputedStyle(el).backgroundImage)) return true;
    for (const pseudo of ["::before", "::after"]) {
      const content = getComputedStyle(el, pseudo).content;
      if (content !== "none" && content !== "normal") return true;
    }
    return Array.from(el.querySelectorAll("*")).some((inner) => {
      const r = inner.getBoundingClientRect();
      return r.width > 2 && r.height > 2 && getComputedStyle(inner).visibility === "visible";
    });
  };

  const samples: ControlBoundarySample[] = [];
  let limitReached = false;
  let judged = 0;
  let leftOut = 0;
  for (const el of Array.from(document.querySelectorAll(SELECTOR))) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) continue;
    // The widest drawn side, because a bottom-only border — the material
    // text-field look — is the commonest control boundary of all, and the
    // first version read only the top and skipped every one of them.
    const sides = [
      { w: parseFloat(cs.borderTopWidth) || 0, style: cs.borderTopStyle, color: cs.borderTopColor },
      { w: parseFloat(cs.borderBottomWidth) || 0, style: cs.borderBottomStyle, color: cs.borderBottomColor },
      { w: parseFloat(cs.borderLeftWidth) || 0, style: cs.borderLeftStyle, color: cs.borderLeftColor },
      { w: parseFloat(cs.borderRightWidth) || 0, style: cs.borderRightStyle, color: cs.borderRightColor },
    ].filter((b) => b.w >= 1 && b.style !== "none" && b.style !== "hidden");
    if (sides.length === 0) continue;
    const side = sides.reduce((a, b) => (b.w > a.w ? b : a));

    // Disabled controls are exempt from 1.4.11 by the criterion's own text.
    const disabled =
      (el as HTMLButtonElement).disabled === true || el.getAttribute("aria-disabled") === "true";
    const content = showsContent(el);
    // Only controls that will be judged use up the limit. Counting labelled
    // buttons too would let a long toolbar hide the form under it.
    if (disabled || content) {
      if (leftOut >= MAX) continue;
      leftOut += 1;
    } else {
      if (judged >= MAX) {
        limitReached = true;
        break;
      }
      judged += 1;
    }

    // What the border is seen against: every ancestor background down to the
    // first opaque one. A see-through panel over a navy page is navy with a
    // tint, and reading the panel's colour alone called it white.
    const surfaceStack: string[] = [];
    let surfaceHasImage = false;
    let node: Element | null = el.parentElement;
    while (node) {
      const ns = getComputedStyle(node);
      if (ns.backgroundImage && ns.backgroundImage !== "none") {
        surfaceHasImage = true;
        break;
      }
      const alpha = /^rgba\((?:[^,]+,){3}\s*([\d.]+)\s*\)$/.exec(ns.backgroundColor);
      const clear = ns.backgroundColor === "transparent" || (alpha !== null && Number(alpha[1]) === 0);
      if (!clear) {
        surfaceStack.push(ns.backgroundColor);
        // Opaque, or written in a form nothing here can read. Either way
        // there is no use in looking further down.
        if (!alpha || Number(alpha[1]) >= 1) break;
      }
      node = node.parentElement;
    }
    // A small picture placed once, like the arrow on a styled list, leaves the
    // fill readable. A gradient or a covering picture does not.
    const ownImage = cs.backgroundImage;
    const fillHasImage =
      !!ownImage &&
      ownImage !== "none" &&
      (/gradient\(/.test(ownImage) ||
        !/^no-repeat(,\s*no-repeat)*$/.test(cs.backgroundRepeat) ||
        /cover|contain|100%/.test(cs.backgroundSize));

    const parts: string[] = [];
    let pathNode: Element | null = el;
    while (pathNode && pathNode.nodeType === 1 && (parts.length < 6 || document.querySelectorAll(parts.join(" > ")).length > 1)) {
      if (pathNode.id && document.querySelectorAll(`#${CSS.escape(pathNode.id)}`).length < 2) {
        parts.unshift(`#${CSS.escape(pathNode.id)}`);
        break;
      }
      let sel = pathNode.tagName.toLowerCase();
      const parent: Element | null = pathNode.parentElement;
      if (parent) {
        const tag = pathNode.tagName;
        const siblings = Array.from(parent.children).filter((c: Element) => c.tagName === tag);
        if (siblings.length > 1) sel += `:nth-of-type(${siblings.indexOf(pathNode) + 1})`;
      }
      parts.unshift(sel);
      pathNode = parent;
    }
    samples.push({
      selector: parts.join(" > "),
      snippet: (el.outerHTML || "").slice(0, 200),
      tag: el.tagName.toLowerCase(),
      borderColor: side.color,
      borderWidth: side.w,
      backgroundColor: cs.backgroundColor,
      fillHasImage,
      surfaceStack,
      surfaceHasImage,
      showsContent: content,
      disabled,
    });
  }
  return { samples, limitReached };
}

/** The colour the screen shows behind the border: the stack painted from the
 *  bottom up, on the white a browser paints under everything. Null when one of
 *  the colours cannot be read (oklch(), color()). */
function flattenSurface(stack: string[]): Rgb | null {
  let surface: Rgb = { r: 255, g: 255, b: 255 };
  for (const layer of [...stack].reverse()) {
    const colour = parseColour(layer);
    if (!colour) return null;
    surface = composite(colour, alphaOf(layer), surface);
  }
  return surface;
}

/**
 * Pure and deterministic. One card — a form whose every input has the same
 * faint border is one decision, made once, applied everywhere.
 */
export function evaluateControlContrast(
  boundaries: ControlBoundaries | undefined
): AccessibilityFinding[] {
  if (!boundaries?.samples.length) return [];
  const faint = boundaries.samples.filter((s) => {
    if (s.disabled || s.showsContent) return false;
    if (s.surfaceHasImage || s.fillHasImage) return false;
    const border = parseColour(s.borderColor);
    const surface = flattenSurface(s.surfaceStack);
    if (!border || !surface) return false;
    const own = parseColour(s.backgroundColor);
    const ownAlpha = alphaOf(s.backgroundColor);
    if (!own && ownAlpha > 0) return false; // a fill nothing here can read
    const borderAlpha = alphaOf(s.borderColor);
    // A fully transparent border is no border; the no-boundary case is out
    // of scope on purpose — see the module note.
    if (borderAlpha === 0) return false;
    const drawn = composite(border, borderAlpha, surface);
    // Judged against the better of its two surfaces, like the focus ring: a
    // border legible against the control's own fill is a border you can see.
    const surfaces = [surface];
    if (own && ownAlpha > 0) {
      const fill = composite(own, ownAlpha, surface);
      // A fill that stands out from the page marks the control by itself, and
      // the same W3C page then asks nothing of the line round it.
      if (contrastRatio(fill, surface) >= 3) return false;
      surfaces.push(fill);
    }
    const best = Math.max(...surfaces.map((sf) => contrastRatio(drawn, sf)));
    // 3:1 is the criterion's own number. The lower bound is a same-colour
    // tolerance, nothing more: at or below ~1.05 the border IS its surface
    // (a flat design's border property with the surface's colour), which is
    // the no-boundary case this module deliberately does not judge. The
    // first version put the bar at 1.15 and the re-audit caught what that
    // does: a 1.10:1 border — the faintest, worst instance of the exact
    // fault — escaped while 1.2:1 was carded. Detection is monotonic now.
    return best < 3 && best > 1.05;
  });
  if (faint.length === 0) return [];
  const worst = faint[0];
  return [
    {
      id: randomUUID(),
      source: "automated",
      severity: "serious",
      category: "accessibility",
      wcagCriterion: "1.4.11",
      wcagLevel: "AA",
      ruleId: "control-faint-boundary",
      selector: worst.selector,
      elementSnippet: worst.snippet,
      description: `${faint.length === 1 ? "A form control draws its border" : `${faint.length} form controls draw their borders`} too faintly to make out: below the 3:1 contrast WCAG requires for a control's visible parts. In bright light the box edges disappear, so people can't see where to click and type.`,
      suggestedFix:
        "Darken the borders until they reach 3:1 against the background they sit on. One shade change on the shared input style usually fixes every control at once.",
      helpUrl: "https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast.html",
    },
  ];
}
