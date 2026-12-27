import { randomUUID } from "node:crypto";
import type { AccessibilityFinding } from "../../types/report.js";
import type { DialogKeyboardResult } from "../render/renderPage.js";
import { contrastRatio, parseColour, type Rgb } from "../contrast/suggestAccessibleColour.js";

/** 1.4.11 Non-text Contrast: 3:1 for anything identifying a component state. */
const FOCUS_CONTRAST_MIN = 3;

// Evaluates the results of a real keyboard walk-through: renderPage.ts
// presses Tab through the page (see captureKeyboardNavigation) and records,
// for every stop, the focused element's indicator styles plus the same
// styles once focus has moved on. Comparing the two tells us whether a
// sighted keyboard user can actually SEE where they are — WCAG 2.4.7 Focus
// Visible (AA) — and whether focus ever gets stuck — WCAG 2.1.2 No Keyboard
// Trap (A). This is interaction-level checking that static analysis (axe)
// deliberately doesn't attempt.

export interface TabStop {
  selector: string;
  tag: string;
  // Indicator-relevant computed styles while the element was focused.
  focused: FocusStyles;
  // Same styles re-read after focus moved on; null when the element could
  // not be re-resolved (detached, re-rendered) — those stops are skipped.
  unfocused: FocusStyles | null;
  // Set when the element was entirely covered by pinned chrome at the
  // moment it held focus — the 2.4.11 failure, measured directly.
  obscured?: { coveredBy: string } | null;
}

export interface FocusStyles {
  outlineStyle: string;
  outlineWidth: string;
  outlineColor: string;
  boxShadow: string;
  backgroundColor: string;
  borderColor: string;
  /** Nearest opaque ancestor background — what the ring is seen against. */
  backdropColor: string;
}

/** A control a mouse can operate that the keyboard cannot reach at all. */
export interface MouseOnlyControl {
  selector: string;
  snippet: string;
  tag: string;
  /** Visible text, used to name the control in the finding. */
  label: string;
  /** True when Tab reaches it (a tabindex made it focusable) but no key
   *  handler exists — pressing Enter does nothing. False when the keyboard
   *  cannot reach it at all. Two different sentences for the reader. */
  focusable: boolean;
}

/** What the walk's stops sit in, by stop selector. The trap rule needs it:
 *  focus that stays put is right inside an open dialog and usual in an editor. */
export interface StopContext {
  /** The dialogs holding each stop, by the selectors the dialog probe uses. */
  dialogsOf: Record<string, string[]>;
  /** Stops in editable text or a code editor, where Tab types a tab. */
  editors: string[];
}

export interface KeyboardNavResult {
  stops: TabStop[];
  /** Absent when it could not be read; the trap rule then excuses nothing. */
  stopContext?: StopContext;
  /** The recorded tab sequence compared against document order — the
   *  comparison the walk collected the data for and never made. */
  orderAnomalies?: {
    positiveTabindex: Array<{ selector: string; tabindex: number }>;
    domInversions: Array<{ earlierStop: string; laterStop: string }>;
  };
  /**
   * Elements carrying a click handler that no amount of tabbing will reach.
   */
  mouseOnly: MouseOnlyControl[];
  /**
   * True when the mouse-only probe itself threw. It guards this layer's only
   * critical-severity rule, so a crashed probe must be distinguishable from
   * a clean page — the render pass surfaces it in incompleteChecks.
   */
  mouseOnlyFailed?: boolean;
  // True when tabbing wrapped back to <body> before the cap — we saw the
  // whole tab cycle, not just a prefix of it.
  reachedEnd: boolean;
  // Set when the walk threw partway through. Without it an aborted walk is
  // indistinguishable from a page with no keyboard problems, and the report
  // quietly scores the site as if we had checked.
  failed?: boolean;
  // Set when the render ran out of time and the walk was cut short. Same
  // reasoning as `failed`, different cause: a heavy page now degrades rather
  // than failing outright, and the degrading has to be visible or the report
  // claims a clean keyboard pass it never finished.
  truncated?: boolean;
}

/** Runs inside the browser page through toBrowserScript, right after the walk
 *  and before any later probe can close a dialog. Self-contained. */
export function collectStopContextInPage(arg: { stops: string[]; dialogs: string[] }): StopContext {
  const find = (selector: string): Element | null => {
    try {
      return document.querySelector(selector);
    } catch {
      return null;
    }
  };
  const dialogs = arg.dialogs.map((selector) => ({ selector, el: find(selector) }));
  const dialogsOf: Record<string, string[]> = {};
  const editors: string[] = [];
  for (const stop of arg.stops) {
    const el = find(stop);
    if (!el) continue;
    const around = dialogs.filter((d) => d.el?.contains(el)).map((d) => d.selector);
    if (around.length > 0) dialogsOf[stop] = around;
    if ((el as HTMLElement).isContentEditable || el.closest(".monaco-editor, .CodeMirror, .cm-editor, .ace_editor")) {
      editors.push(stop);
    }
  }
  return { dialogsOf, editors };
}

/**
 * The lap a walk was going round when it ended, as positions in the walk.
 * An open dialog that holds focus gives one: a, b, c, a, b, c and so on until
 * the presses run out. Null when the walk ended on new ground.
 */
function closingLap(selectors: string[]): { start: number; length: number } | null {
  const last = selectors.length - 1;
  let lap: { start: number; length: number } | null = null;
  let most = 0;
  for (let length = 2; length <= last; length++) {
    let same = 0;
    while (last - same - length >= 0 && selectors[last - same] === selectors[last - same - length]) same++;
    if (same > most) {
      most = same;
      lap = { start: last - same - length + 1, length };
    }
  }
  return lap;
}

/**
 * The backward moves that say something about the page's order.
 *
 * Focus going round an open dialog has to come back to the first control, and
 * that move goes backwards on every correct dialog. The walk counted it once
 * per lap, so a well-made dialog read as over a hundred jumps. One backward
 * move per lap is therefore left out, and each other move counts once however
 * often it was repeated. A walk that reached the end of the page went round
 * nothing, so it loses none.
 */
function realInversions(nav: KeyboardNavResult): Array<{ earlierStop: string; laterStop: string }> {
  const key = (from: string, to: string) => `${from}\n${to}`;
  const moves = new Map((nav.orderAnomalies?.domInversions ?? []).map((m) => [key(m.earlierStop, m.laterStop), m]));
  const walked = nav.stops.map((s) => s.selector);
  const lap = nav.reachedEnd ? null : closingLap(walked);
  if (lap) {
    let wrap: string | undefined;
    for (let i = lap.start; i < lap.start + lap.length; i++) {
      const move = key(walked[i], walked[i + 1]);
      if (moves.has(move)) wrap = move;
    }
    if (wrap !== undefined) moves.delete(wrap);
  }
  return [...moves.values()];
}

/**
 * Whether the dialog probe has already settled what holds these stops.
 *
 * Holding focus inside an open dialog is correct, so two buttons taking turns
 * in one are no trap once a way out was seen to work: Escape closed it, one of
 * its own buttons closed it, or Tab left it. Being in a dialog excuses nothing
 * by itself. "Tab left it" counts only when focus was inside first, because
 * focus that started elsewhere on the page never tried to get out.
 *
 * Where the probe proved the opposite, it reports the dialog itself
 * (dialog-keyboard-trap), and a second critical card for a button inside it
 * would be the same fault twice.
 */
function settledByDialogProbe(
  stops: string[],
  context: StopContext | undefined,
  dialogs: DialogKeyboardResult[]
): boolean {
  return dialogs.some(
    (d) =>
      stops.every((s) => context?.dialogsOf[s]?.includes(d.selector)) &&
      (d.closedByEscape || !!d.keyboardExit || !d.focusEscapes || d.tabLeftFromInside === true)
  );
}

function hasVisibleIndicator(stop: TabStop): boolean {
  const { focused, unfocused } = stop;
  if (!unfocused) return true; // can't compare — assume the best
  // A transparent outline is not an indicator. `outline: 3px solid
  // transparent` is a real and deliberate pattern — it gives Windows High
  // Contrast Mode something to recolour while a box-shadow does the visible
  // work — so the shadow check below is what rightly clears gov.uk and
  // wikipedia.org. But a page carrying only the transparent outline shows the
  // user nothing, and counting it as an indicator hid exactly that case.
  const hasOutline =
    focused.outlineStyle !== "none" &&
    parseFloat(focused.outlineWidth) > 0 &&
    alphaOf(focused.outlineColor) > 0;
  return (
    hasOutline ||
    focused.boxShadow !== unfocused.boxShadow ||
    focused.backgroundColor !== unfocused.backgroundColor ||
    focused.borderColor !== unfocused.borderColor
  );
}

/**
 * How well a focus ring stands out, judged against both surfaces it touches.
 *
 * An outline is drawn just outside the element's border box, so it runs
 * between two colours: the element's own background on the inside and
 * whatever the element sits on outside. A ring that contrasts with either one
 * is a ring you can see, so the better of the two is what counts. Taking only
 * the outer surface would report a dark button's dark focus ring as invisible
 * when it is plainly legible against the pale page behind it.
 *
 * Translucency has to be flattened first, or the maths runs against colours
 * nobody can see. `rgba(0, 0, 0, 0)` is how a computed style reports "no
 * background", and read as plain channels it is pure black — so a pale ring
 * on a transparent element scored about 15:1 against a surface that is not
 * there, and the check went quiet on exactly the elements most likely to be
 * at fault. Everything is composited onto the opaque backdrop before being
 * compared, which is what the screen does.
 */
function ringContrast(focused: FocusStyles): number {
  const ring = parseColour(focused.outlineColor);
  const backdrop = parseColour(focused.backdropColor);
  if (!ring || !backdrop) return Infinity; // unreadable — do not judge
  const ringAlpha = alphaOf(focused.outlineColor);
  // A fully transparent ring is not a faint ring, it is no ring. Saying it
  // fails on contrast would name the wrong fault; hasVisibleIndicator treats
  // it as absent, so keyboard-no-visible-focus is the rule that speaks.
  if (ringAlpha === 0) return Infinity;

  const surfaces: Rgb[] = [backdrop];
  const own = parseColour(focused.backgroundColor);
  const ownAlpha = alphaOf(focused.backgroundColor);
  if (own && ownAlpha > 0) surfaces.push(composite(own, ownAlpha, backdrop));

  return Math.max(...surfaces.map((s) => contrastRatio(composite(ring, ringAlpha, s), s)));
}

/**
 * Alpha from a computed colour, 1 when it carries none.
 *
 * Necessary because getComputedStyle reports translucency the contrast maths
 * cannot see: parseColour reads only the three channels, so `rgba(0,0,0,0)`
 * arrives as pure black and `rgba(0,0,0,0.15)` over red arrives as black too.
 * Measured on real pages — gov.uk and wikipedia.org both draw
 * `outline: solid transparent` and let a box-shadow do the visible work, and
 * smashingmagazine.com layers `rgba(0, 0, 0, 0.15)` over its red banner.
 */
export function alphaOf(colour: string): number {
  const s = colour.trim().toLowerCase();
  if (s === "transparent") return 0;
  const m = /^rgba\(\s*[\d.]+[\s,]+[\d.]+[\s,]+[\d.]+[\s,/]+([\d.]+)\s*\)$/.exec(s);
  if (!m) return 1;
  const a = Number(m[1]);
  return Number.isFinite(a) ? Math.min(1, Math.max(0, a)) : 1;
}

/** Flattens a translucent colour onto an opaque one, as the screen does. */
export function composite(fg: Rgb, alpha: number, bg: Rgb): Rgb {
  if (alpha >= 1) return fg;
  return {
    r: fg.r * alpha + bg.r * (1 - alpha),
    g: fg.g * alpha + bg.g * (1 - alpha),
    b: fg.b * alpha + bg.b * (1 - alpha),
  };
}

function makeFinding(
  ruleId: string,
  severity: AccessibilityFinding["severity"],
  wcagCriterion: string,
  wcagLevel: "A" | "AA",
  helpUrl: string,
  selector: string,
  description: string,
  suggestedFix: string,
  elementSnippet?: string
): AccessibilityFinding {
  return {
    id: randomUUID(),
    source: "automated",
    severity,
    category: "accessibility",
    wcagCriterion,
    wcagLevel,
    selector,
    elementSnippet: elementSnippet || undefined,
    description,
    suggestedFix,
    ruleId,
    helpUrl,
  };
}

/**
 * Pure and deterministic — one grouped finding per rule, consistent with the
 * typography and motion checks.
 */
export function evaluateKeyboardNav(
  nav: KeyboardNavResult,
  dialogs: DialogKeyboardResult[] = []
): AccessibilityFinding[] {
  const findings: AccessibilityFinding[] = [];

  // Controls only a mouse can use. Checked before the tab-stop rules and
  // independently of them: the fault is that these elements never appear as a
  // tab stop at all, so an empty or failed walk says nothing about them.
  for (const c of nav.mouseOnly ?? []) {
    findings.push(
      makeFinding(
        "keyboard-mouse-only",
        // The highest severity this layer reports, and it is the right one.
        // A missing focus outline makes a task hard; this makes it
        // impossible. Anyone who cannot use a mouse — a motor disability, a
        // screen reader user, someone whose trackpad has died — cannot reach
        // this control by any means.
        "critical",
        "2.1.1",
        "A",
        "https://www.w3.org/WAI/WCAG21/Understanding/keyboard.html",
        c.selector,
        // Written for the person who owns the site, not the one who builds
        // it. The tag name was in this sentence three times, and "<div>" is
        // an answer to a question a non-developer has not asked — they need
        // to know something on their page cannot be reached, and why. The
        // exact element is named in the technical version and shown in the
        // picture; whoever fixes it will not be short of detail.
        c.focusable
          ? `${c.label ? `"${c.label}"` : "A control on this page"} responds when you click it, and the Tab key does reach it. But pressing Enter or Space there does nothing.`
          : `${c.label ? `"${c.label}"` : "A control on this page"} responds when you click it, but pressing Tab never reaches it. It is not a button, a link or a form field, so the Tab key passes over it.`,
        // Plain instruction first, because that is the one the owner can act
        // on — brief their developer, or check it was done. The specifics
        // follow, addressed to whoever writes the code, so the technical
        // half is clearly not homework for the reader.
        "Rebuild it as a real button, or as a link if it takes you somewhere. The keyboard reaches buttons and links with no extra code.\n\nIf it has to stay as it is, make two changes. Add `tabindex=\"0\"` and `role=\"button\"` so the keyboard reaches it and a screen reader calls it a button. Handle Enter and Space in a keydown handler: a click handler never runs from the keyboard.",
        c.snippet
      )
    );
  }

  if (nav.stops.length === 0) return findings;

  // 2.4.11 Focus Not Obscured, from the walk's own geometry: stops that were
  // entirely covered by pinned chrome at the moment they held focus. One
  // card — a sticky bar that swallows one stop swallows its neighbours too.
  // Criterion 2.4.11 is WCAG 2.2, so this surfaces through the readiness
  // block and stays out of the 2.1 score — a duty that has not started yet
  // must not move a number that claims to measure the current one.
  const obscuredStops = nav.stops.filter((st) => st.obscured);
  if (obscuredStops.length > 0) {
    const first = obscuredStops[0];
    findings.push(
      makeFinding(
        "keyboard-focus-obscured",
        "serious",
        "2.4.11",
        "AA",
        "https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html",
        first.selector,
        `${obscuredStops.length === 1 ? "One control is" : `${obscuredStops.length} controls are`} hidden behind ${first.obscured!.coveredBy} when ${obscuredStops.length === 1 ? "it receives" : "they receive"} keyboard focus. The keyboard user can't see which control is active.`,
        "Leave room under the pinned bar: set scroll-padding on the page, or make the bar smaller. The element the keyboard lands on has to be at least partly visible while it has focus."
      )
    );
  }

  // 2.4.3 Focus Order, from the comparison the walk now actually makes.
  // Positive tabindex is the cause and the inversions are its symptom, so
  // when both are present only the cause is carded — one fault, one card.
  const anomalies = nav.orderAnomalies && {
    // Once per control: a walk going round a dialog meets the same one again.
    positiveTabindex: [...new Map(nav.orderAnomalies.positiveTabindex.map((p) => [p.selector, p])).values()],
    domInversions: realInversions(nav),
  };
  if (anomalies && anomalies.positiveTabindex.length > 0 && anomalies.domInversions.length > 0) {
    const first = anomalies.positiveTabindex[0];
    findings.push(
      makeFinding(
        "keyboard-positive-tabindex",
        "moderate",
        "2.4.3",
        "A",
        "https://www.w3.org/WAI/WCAG21/Understanding/focus-order.html",
        first.selector,
        `${anomalies.positiveTabindex.length === 1 ? "A control uses" : `${anomalies.positiveTabindex.length} controls use`} a positive tabindex (${first.tabindex}), which takes ${anomalies.positiveTabindex.length === 1 ? "it" : "them"} out of the page's normal tab order${anomalies.domInversions.length > 0 ? ` – the walk measured ${anomalies.domInversions.length} place${anomalies.domInversions.length === 1 ? "" : "s"} where focus jumps backwards through the page` : ""}. Everything without a number then comes after everything with one.`,
        "Remove the positive tabindex values and let the DOM order carry the tab order. If the visual order is the problem, reorder the markup."
      )
    );
  } else if (anomalies && anomalies.positiveTabindex.length > 0) {
    // Positive tabindex with NO measured jump: the walk saw a meaningful
    // order despite the attribute. F44 makes the attribute a failure when
    // it disorders the page, and the re-audit judged the attribute-alone
    // claim an overclaim — so without corroboration this is advice, not a
    // Level A failure, and it stays out of the conformance table.
    const first = anomalies.positiveTabindex[0];
    findings.push({
      id: randomUUID(),
      source: "automated",
      severity: "minor",
      category: "design-clarity",
      selector: first.selector,
      ruleId: "keyboard-positive-tabindex-advisory",
      description: `${anomalies.positiveTabindex.length === 1 ? "A control uses" : `${anomalies.positiveTabindex.length} controls use`} a positive tabindex (${first.tabindex}). The walk measured no broken order this time, but every focusable element added to the page later will come after the numbered ones in the tab order.`,
      suggestedFix:
        "Remove the positive tabindex values and let the page order carry the tab order.",
      helpUrl: "https://www.w3.org/WAI/WCAG21/Understanding/focus-order.html",
    });
  } else if (anomalies && anomalies.domInversions.length > 0) {
    const first = anomalies.domInversions[0];
    findings.push(
      makeFinding(
        "keyboard-focus-order",
        "moderate",
        "2.4.3",
        "A",
        "https://www.w3.org/WAI/WCAG21/Understanding/focus-order.html",
        first.laterStop,
        `Tabbing through this page jumps backwards ${anomalies.domInversions.length === 1 ? "once" : `${anomalies.domInversions.length} times`}: focus lands on an element that sits earlier in the page than the one before it.`,
        "Make the tab order follow the page order. The usual causes are CSS that visually reorders content and scripts that move focus. Reorder the markup instead."
      )
    );
  }

  // Focus trap / stuck focus: the same element stays focused across three
  // or more consecutive Tab presses.
  let runLength = 1;
  let trappedSelector: string | null = null;
  for (let i = 1; i < nav.stops.length; i++) {
    // Not a frame: while focus moves between the controls inside one, the
    // page's own active element is the frame on every press, so any embed
    // with three controls (a video player, a map, a payment form) read as
    // stuck focus.
    const tag = (nav.stops[i].tag ?? "").toLowerCase();
    const isFrame = tag === "iframe" || tag === "frame";
    const { selector } = nav.stops[i];
    if (!isFrame && selector === nav.stops[i - 1].selector) {
      runLength += 1;
      // An editor types a tab when Tab is pressed, and WCAG allows that where
      // the page says which other key leaves it. The walk presses Tab alone,
      // so it cannot tell. The walk still ends there and is marked cut short.
      const undecided = nav.stopContext?.editors.includes(selector);
      if (runLength >= 3 && !undecided && !settledByDialogProbe([selector], nav.stopContext, dialogs)) {
        trappedSelector = selector;
        break;
      }
    } else {
      runLength = 1;
    }
  }
  // The two-element trap: A→B→A→B… never reaching the rest of the page. The
  // same-selector run above only catches focus that cannot move at all; the
  // short repeating cycle is the commoner widget trap, and the recorded stop
  // sequence already carries the evidence. Judged only at the END of a walk
  // that never wrapped — a mid-page A,B,A,B that later escapes is a tab
  // order quirk, not a trap.
  if (!trappedSelector && !nav.reachedEnd && nav.stops.length >= 6) {
    const t = nav.stops.slice(-6).map((s) => s.selector);
    const twoCycle =
      t[0] === t[2] && t[2] === t[4] &&
      t[1] === t[3] && t[3] === t[5] &&
      t[0] !== t[1];
    if (twoCycle && !settledByDialogProbe([t[4], t[5]], nav.stopContext, dialogs)) trappedSelector = t[4];
  }
  if (trappedSelector) {
    findings.push(
      makeFinding(
        "keyboard-focus-trap",
        "critical",
        "2.1.2",
        "A",
        "https://www.w3.org/WAI/WCAG21/Understanding/no-keyboard-trap.html",
        trappedSelector,
        "Keyboard focus gets stuck: pressing Tab repeatedly leaves focus on the same element. Keyboard users can't move past it to reach the rest of the page.",
        "Make sure every element the Tab key reaches passes focus on when you press Tab. Check for JavaScript that cancels keydown events or re-focuses the element."
      )
    );
  }

  // Invisible focus: element focused but visually indistinguishable from
  // its unfocused state (no outline, and no box-shadow/background/border
  // change).
  const comparable = nav.stops.filter((s) => s.unfocused !== null);
  const invisible = comparable.filter((s) => !hasVisibleIndicator(s));
  // Require at least two offenders (or every stop being invisible) before
  // reporting — a single odd element is more likely a measurement artifact
  // than a real site-wide pattern like `outline: none`.
  if (invisible.length >= 2 || (invisible.length === 1 && comparable.length === 1)) {
    findings.push(
      makeFinding(
        "keyboard-no-visible-focus",
        "serious",
        "2.4.7",
        "AA",
        "https://www.w3.org/WAI/WCAG21/Understanding/focus-visible.html",
        invisible[0].selector,
        `Moving through the page with the Tab key gives no visible sign of where you are. ${invisible.length} of ${comparable.length} keyboard stops show no outline, highlight or other visual change.`,
        "Remove `outline: none` (or provide a replacement) so every interactive element shows a clear focus indicator. For example, `:focus-visible { outline: 2px solid; outline-offset: 2px; }`."
      )
    );
  }

  // A focus ring too faint to notice. The checklist this came from calls the
  // focus indicator the single most common failure, and a 1px pale-grey
  // outline fails it just as surely as `outline: none` — it is technically
  // present and practically invisible.
  //
  // Two constraints keep this honest, both from the standard itself:
  //
  // 1. Browser default focus styles are exempt. 1.4.11's Understanding
  //    document says so outright: "Where the focus style of the user agent is
  //    not adjusted ... the default focus style is exempt from contrast
  //    requirements (but must still be visible)." Chrome's default ring
  //    computes as `outline-style: auto`, and authors essentially never write
  //    that themselves, so it is a reliable marker for "untouched". Reporting
  //    those would be inventing a fault the standard explicitly excuses —
  //    the same error as claiming a criterion the version under test does not
  //    contain.
  //
  // 2. An element with a box-shadow ring is skipped. `box-shadow: 0 0 0 3px`
  //    is a common way to draw a focus indicator, and the shadow can be doing
  //    the visible work while the outline is a faint leftover. Parsing shadow
  //    colours reliably is another problem; declining to judge that case is
  //    better than guessing at it.
  //
  // Note this is 1.4.11 Non-text Contrast, not 2.4.7. WCAG 2.2 does add a
  // criterion specifically about how a focus indicator looks — but that is
  // 2.4.13 Focus Appearance, and it is Level AAA, so it would carry no legal
  // weight. 1.4.11 is AA and in WCAG 2.1, and its Understanding document
  // states that with 2.4.7 "the visual focus indicator ... must have
  // sufficient contrast against the adjacent background".
  const faint = comparable.filter((s) => {
    const { focused } = s;
    if (focused.outlineStyle === "auto") return false; // UA default, exempt
    if (focused.outlineStyle === "none") return false; // handled above
    if (parseFloat(focused.outlineWidth) <= 0) return false;
    if (s.unfocused && focused.boxShadow !== s.unfocused.boxShadow) return false;
    return ringContrast(focused) < FOCUS_CONTRAST_MIN;
  });
  if (faint.length >= 2) {
    const worst = faint[0];
    const ratio = ringContrast(worst.focused);
    findings.push(
      makeFinding(
        "keyboard-faint-focus",
        "serious",
        "1.4.11",
        "AA",
        "https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast.html",
        worst.selector,
        // Just the measurement. The widget shows this above "Why this
        // matters", which already covers why a faint ring survives testing,
        // and saying it twice in consecutive paragraphs was the exact fault
        // this report gets criticised for elsewhere.
        `At ${faint.length} of the ${comparable.length} keyboard stops, the focus ring measures roughly ${ratio.toFixed(1)}:1 against what sits behind it. Three to one is the minimum for an indicator to count as visible.`,
        "Make two changes: a stronger colour and a thicker line. Pick a focus colour at least three times as light or dark as whatever sits behind it, which in practice means a firm dark tone or your brand colour, not a pale grey.\n\nDraw it at 2px or more, and add `outline-offset: 2px` so the ring sits just off the control rather than merging into its own border."
      )
    );
  }

  return findings;
}
