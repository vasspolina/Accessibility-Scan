import type { ElementHandle, Frame, Locator, Page, Response } from "playwright";
import { createRequire } from "node:module";
import { encodeShot, shootElement, shootRect, shootView } from "./sharpShots.js";
import sharp from "sharp";
import { env } from "../../config/env.js";
import { withPage } from "./browserPool.js";
import { isPrivateOrReservedIp } from "../../middleware/ssrfGuard.js";
import {
  collectTypographyBlocksInPage,
  evaluateTypography,
  type TypographyBlock,
} from "../typography/analyzeTypography.js";
import { evaluateMotion } from "../motion/analyzeMotion.js";
import { evaluateComponents } from "../components/analyzeComponents.js";
import { evaluateDialogs } from "../dialog/analyzeDialogs.js";
import { collectMobileSignalsInPage, collectReflow320InPage, type MobileSignals } from "../mobile/analyzeMobile.js";
import {
  collectDarkPatternSignalsInPage,
  evaluateDarkPatterns,
  type DarkPatternSignals,
} from "../darkPatterns/analyzeDarkPatterns.js";
import {
  collectScreenReaderScriptInPage,
  condenseScreenReaderScript,
} from "../screenReader/analyzeScreenReader.js";
import { collectControlBoundariesInPage, type ControlBoundaries } from "../contrast/analyzeControlContrast.js";
import {
  measureTextClippingInPage,
  TEXT_SPACING_CSS,
  TEXT_ZOOM_CSS,
  type ClipMeasurement,
  type TextResizeSignals,
} from "../textResize/analyzeTextResize.js";
import type { ScreenReaderScript } from "../../types/report.js";
import type { ReadabilitySignals } from "../readability/analyzeReadability.js";
import { collectReflowHeightInPage, REFLOW_HEIGHT, type ReflowHeightSignals } from "../reflowHeight/analyzeReflowHeight.js";
import { measureUndecidedContrast, type PixelContrastResult } from "../contrast/pixelContrast.js";
import { probeHoverContent, type HoverContentResult } from "../interaction/hoverContent.js";
import { collectStructureInPage, type StructureSignals } from "../structure/collectStructure.js";
import { collectCaptchasInPage, type CaptchaSignal } from "../structure/collectCaptchas.js";
import { collectLanguageBlocksInPage, type LanguageBlock } from "../language/collectLanguageBlocks.js";
import { FIELDS_GONE, probeInputChange, REMEMBER_FIELDS, type InputChangeResult } from "../interaction/inputChange.js";
import { FIND_UNREACHABLE_FIELDS, type UnreachableField } from "../keyboard/unreachableFields.js";
import { probeStateContrast, type StateContrastResult } from "../contrast/stateContrast.js";
import { openAndMeasure, type FormErrorProbe, type OpenedPanel } from "../interaction/openAndMeasure.js";
import { SKIP_LINK_PATTERN } from "../components/skipLinkWords.js";
import { INCOMPLETE_CHECKS, type IncompleteCheck } from "./incompleteChecks.js";
import {
  collectStopContextInPage,
  type FocusStyles,
  type KeyboardNavResult,
  type MouseOnlyControl,
  type StopContext,
  type TabStop,
} from "../keyboard/analyzeKeyboard.js";
import { logger } from "../../utils/logger.js";
import { authenticate, AuthError, sessionWasLost, type AuthConfig } from "../auth/authenticate.js";
import { OVERLAY_MARKER_SELECTORS, type OverlaySignals } from "../overlay/analyzeOverlay.js";

const require = createRequire(import.meta.url);

export interface DomSignals {
  pageTitle: string;
  headingTree: Array<{ level: number; text: string; selector: string }>;
  landmarks: Array<{ role: string; label: string | null; selector: string }>;
  // inLink: the image is the content of a link, so its description has to
  // say where the link goes. Optional so a hand-built DomSignals in a test
  // need not carry it.
  images: Array<{ selector: string; alt: string | null; src: string; inLink?: boolean }>;
  /* Data tables, for 1.3.1: a grid of cells with no header cell anywhere
     is one the screen reader cannot navigate by column or row. Layout
     tables (role presentation/none) are not data and are not listed. */
  tables: Array<{ selector: string; rows: number; cols: number; hasHeaderCells: boolean; hasCaption: boolean; textCells: number; holdsLayout?: boolean }>;
  /* Same-page links near the top that read like skip links, and whether
     their target exists. axe checks only skip links that are visually
     offscreen; a visible one pointing at nothing was "inapplicable". */
  skipLinks: Array<{ selector: string; href: string; text: string; targetExists: boolean }>;
  interactiveElements: Array<{
    type: string;
    selector: string;
    accessibleName: string;
    href?: string;
    hasVisibleText: boolean;
  }>;
  forms: Array<{
    selector: string;
    fields: Array<{
      selector: string;
      type: string;
      accessibleLabel: string | null;
      hasProgrammaticLabel: boolean;
      name: string | null;
      autocomplete: string | null;
      required: boolean;
      // The three facts 3.3.2 turns on and the label signal alone can't
      // carry: a title is a (discouraged but conforming) label, a
      // placeholder is not one, and a hidden field is not judged.
      title: string | null;
      placeholder: string | null;
      visible: boolean;
      hasAdjacentText: boolean;
    }>;
    errorMessages: Array<{ selector: string; text: string; isAssociatedWithField: boolean }>;
  }>;
  /** Fields in no <form>, beside a button: a form to the person filling it
   *  in, and to the checks by hand. No scored rule reads these. */
  looseForms?: DomSignals["forms"];
  // Every link on the page with its accessible text and destination, kept
  // out of the Claude payload so it can be complete rather than capped at 60.
  // Feeds the vague-link-text check (WCAG 2.4.4).
  linkTexts: Array<{ selector: string; text: string; href: string }>;
  focusOrderSample: string[];
  animatedElements: Array<{
    selector: string;
    tag: string;
    animationName: string;
    animationIterationCount: string;
    isAutoplayMedia: boolean;
    hasPauseControls: boolean;
  }>;
  respectsReducedMotion: boolean;
  // Audio and video on the page, and third-party players embedded in an
  // iframe. WCAG 1.2.1-1.2.5 are the only criteria this scan had no signal
  // for at all — the renderer looked at media once, for autoplay, and never
  // asked whether any of it carried captions.
  //
  // Nothing here proves a failure and none of it is scored. Whether a video
  // needs captions depends on whether it carries speech, which cannot be
  // read off the DOM: a silent background loop needs none, and captions
  // burned into the picture satisfy the criterion while leaving no <track>
  // behind. What this does is turn "somebody must check your video" into
  // "you have three, here they are".
  mediaElements: Array<{
    selector: string;
    tag: "video" | "audio";
    // A <track> is the only caption mechanism visible to us. Kinds are kept
    // verbatim rather than reduced to a boolean so the analyzer can tell a
    // captions track from a descriptions or metadata one.
    trackKinds: string[];
    muted: boolean;
    hasControls: boolean;
    // A named video is far easier for the reader to go and find than a
    // selector, so the label is carried when the markup offers one.
    label: string;
  }>;
  // src is kept (capped) so the pipeline can ask YouTube and Vimeo whether
  // the embedded video has captions (media/captionTracks.ts).
  mediaEmbeds: Array<{ selector: string; provider: string; title: string; src?: string }>;
  // The navigation, in the order it appears. Meaningless on its own — a
  // single page cannot be inconsistent with itself — and collected purely so
  // the crawler can compare one page against another. WCAG 3.2.3 and 3.2.4
  // are the two criteria that cannot be judged from one page at all, which
  // is why they sat at "needs a person" while the crawler rendered several
  // pages and compared none of them.
  navigation: Array<{ text: string; href: string }>;
  // What the page listens for, recorded by the probe in browserPool.ts.
  // Listeners are invisible in markup, so this is the only evidence behind
  // 2.5.4, 2.1.4 and 2.5.2. Presence is all it establishes — see the probe's
  // own comment for why that stops short of a failure.
  listeners: {
    motion: boolean;
    keyboardGlobal: boolean;
    // Any touchmove/pointermove listener on the page — presence evidence for
    // path-based gestures (2.5.1). Presence only: what the handler does with
    // the gesture is not visible from here, and the report says so.
    gestures: boolean;
    // Elements that act on the press without also handling the release, so
    // there is nothing to move away from before letting go.
    pressWithoutRelease: string[];
    // Controls that look like they act the moment their value changes —
    // WCAG 3.2.2. Read from the markup only: testing this properly would
    // mean changing form values on somebody's live site, which can submit a
    // form or fire a real action, and is not a thing a scan may do
    // uninvited. So this reports the shape, never the behaviour.
    actsOnChange: string[];
  };
  /* Places the page has set aside for announcing something that changes
     without a page load — WCAG 4.1.3. A live region is the only mechanism
     a screen reader has for hearing an update it did not cause, and its
     absence is the one half of this criterion that is visible from the
     markup. */
  liveRegions: number;
  /* Whether a stylesheet answers an orientation with a rotation or by
     hiding the page — WCAG 1.3.4. Somebody with a phone mounted to a
     wheelchair cannot turn it, so a page that only works one way up is a
     page they cannot use. */
  orientationLock: boolean;
  /* Elements whose only tooltip is a title attribute — WCAG 1.4.13. The
     browser's own tooltip cannot be dismissed with Escape, cannot be
     hovered onto to read a long one, and never appears at all for somebody
     using a keyboard or a touchscreen. */
  titleTooltips: number;
  /* Passages written in an alphabet the page's declared language does not
     use, carrying no language of their own — WCAG 3.1.2.

     Script is not language, and this deliberately claims only the part that
     is provable: a run of Cyrillic on a page declaring English is in some
     language, and it is not the one declared. A French passage on an
     English page shares the Latin alphabet and is invisible here — that
     half of the criterion still needs a person. */
  unmarkedScripts: number;
  /* Seconds on a <meta http-equiv="refresh">, or null where there is none.
     A timed refresh reloads or redirects the page out from under whoever is
     reading it, and offers no way to turn it off, extend it, or adjust it —
     which is the whole of WCAG 2.2.1. */
  metaRefreshSeconds: number | null;
  /* What a third-party accessibility overlay leaves in the document: the
     addresses of the page's scripts, and which of the widget elements the
     known vendors build were present. Raw facts only. Which vendor an
     address belongs to is decided in services/overlay/analyzeOverlay.ts,
     where the table lives; the collector is handed that table's selectors
     and knows no vendor by name. */
  overlay: OverlaySignals;
  // Every same-document link with its text — used by the crawler to pick
  // which pages to audit. Separate from interactiveElements, which is capped
  // at 60 and mixes in buttons: a nav-heavy page would truncate the link list
  // before the pages worth auditing appeared in it.
  pageLinks: Array<{ href: string; text: string }>;
  // How many of the page's links pageLinks left out because of its cap.
  // Zero on almost every page. The document inventory
  // (services/documents/inventoryDocuments.ts) counts from pageLinks, so on
  // a page with more links than the cap its counts are a floor, and this is
  // what lets the report say so. Optional so a hand-built DomSignals in a
  // test need not carry it.
  pageLinksNotRead?: number;
  // Modal/popup dialogs currently on the page (cookie banners, newsletter
  // pop-ups, age gates, etc.) — either explicitly marked (role="dialog",
  // <dialog>) or heuristically detected as a viewport-covering overlay.
  // Evaluated for the ARIA dialog pattern in services/dialog/analyzeDialogs.
  dialogs: Array<{
    selector: string;
    role: string; // "dialog" | "alertdialog" | "" (heuristic overlay)
    isNativeDialog: boolean; // a <dialog> element
    hasAccessibleName: boolean;
    ariaModal: boolean;
    looksLikeModalOverlay: boolean; // fixed/absolute, high z-index, covers viewport
    closeControl: { present: boolean; hasAccessibleName: boolean } | null;
    // Whether focus was inside the dialog when the page finished loading.
    hasFocusInside: boolean;
    // On screen when the page settled. A dialog that is not cannot be
    // photographed, and mostly cannot be judged either.
    visible: boolean;
  }>;
  /* Components a keyboard user has to operate and a scan cannot operate for
     them: tab sets, menus, carousels, disclosures, comboboxes, sliders, and
     the controls that open a dialog. Presence only, read from roles, ARIA
     states and the class names the common libraries use. Nothing here is a
     finding: it is what the manual checks (services/manualChecks) are
     written about, so a page with a carousel is told to test its carousel
     and a page without one is not. Optional so a hand-built DomSignals in a
     test need not carry it. */
  widgets?: Array<{
    selector: string;
    kind: "tabs" | "menu" | "carousel" | "disclosure" | "combobox" | "slider" | "dialog-trigger";
    // The component's own name where it has one, else its first words.
    label: string;
  }>;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

// axe-core's own types cover the shape well enough for our purposes without
// pulling in the full runtime dependency graph here.
export interface AxeRunResult {
  testEngine: { name: string; version: string };
  violations: Array<{
    id: string;
    impact: "critical" | "serious" | "moderate" | "minor" | null;
    tags: string[];
    description: string;
    help: string;
    helpUrl: string;
    nodes: Array<{
      // An entry is a plain selector, or — for an element inside a shadow
      // root — an array forming a piercing path: [host selector, inner
      // selector]. axe pierces open shadow roots natively, so any site built
      // from web components produces these.
      target: Array<string | string[]>;
      html: string;
      failureSummary?: string;
      // axe attaches per-check data here. For color-contrast it is the pair of
      // colours and the ratio required, which is everything needed to work out
      // a colour that would pass — see services/contrast.
      any?: Array<{ id: string; data?: unknown; message?: string }>;
      // The checks that failed on this element, with axe's sentence for each:
      // the per-element evidence behind the rule's headline.
      all?: Array<{ id: string; data?: unknown; message?: string }>;
      none?: Array<{ id: string; data?: unknown; message?: string }>;
    }>;
  }>;
  /**
   * Checks that ran and could not reach a verdict.
   *
   * axe is built to report no false positives, and the way it earns that is by
   * routing anything it cannot settle here instead of into violations. Text
   * over a photograph or a gradient is the common case: the engine can read
   * the foreground colour and has no single background colour to measure it
   * against. Video captions are another — it can see a video element and
   * cannot watch it.
   *
   * We discarded this array, which quietly made those cases disappear rather
   * than pass. Measured across five sites: Wikipedia returned 4 violations and
   * 163 undecided nodes, and the Guardian three videos whose captions nobody
   * had confirmed either way.
   */
  incomplete: Array<{
    id: string;
    impact: "critical" | "serious" | "moderate" | "minor" | null;
    tags: string[];
    description: string;
    help: string;
    helpUrl: string;
    nodes: Array<{ target: Array<string | string[]>; html: string }>;
  }>;
}

/**
 * One selector string for an axe node target.
 *
 * target is an array, and its entries can themselves be arrays: a shadow-DOM
 * piercing path of [host, inner]. The old code joined the outer array with a
 * space, which coerces an inner array with commas — and a comma makes a CSS
 * selector LIST, "match the host OR the inner element". Every capture,
 * displayed selector, and deduplication key for a shadow element then pointed
 * at the component's host instead of the element axe flagged. Found by
 * auditing against the element-screenshot spec, which calls this exact case
 * out; our own demo widget is a web component and would have produced these.
 *
 * Flattened with spaces: Playwright's CSS engine pierces open shadow roots
 * with plain descendant selectors, so "my-panel img" resolves for capture.
 * document.querySelector does not pierce — in-page probes that miss simply
 * record their honest "unreachable"/"missing" reason, which the notes
 * machinery already explains.
 */
export function axeTargetToSelector(target: Array<string | string[]>): string {
  return target.flat().join(" ");
}

export interface RenderResult {
  pageTitle: string;
  finalUrl: string;
  axe: AxeRunResult;
  // YAML-style textual accessibility tree from Playwright's ariaSnapshot()
  // (the modern replacement for the removed page.accessibility.snapshot()
  // CDP API) — complementary to the hand-extracted domSignals below.
  ariaSnapshot: string;
  domSignals: DomSignals;
  /** Border colours of visible form controls, for the 1.4.11 boundary check.
   *  undefined when the probe failed. */
  controlBoundaries?: ControlBoundaries;
  /** What happened when disclosure controls were actually activated.
   *  undefined when the pass failed. */
  activation?: DisclosureActivation;
  /** axe color-contrast violations under the page's own dark theme.
   *  undefined when the page has no dark palette or the pass failed. */
  darkContrast?: AxeRunResult["violations"];
  /** axe color-contrast violations at phone width. */
  mobileContrast?: AxeRunResult["violations"];
  renderTimeMs: number;
  /**
   * Milliseconds spent in each named phase of the render.
   *
   * Added after two separate timing problems were diagnosed by guesswork
   * before measurement corrected them: probes suspected of costing seconds
   * that cost about one between them, and a budget that failed on a shared
   * CPU for arithmetic reasons rather than because any page was slow. A
   * render that takes seventy-nine seconds should be able to say where they
   * went without anyone rebuilding it to find out.
   */
  phaseMs: Record<string, number>;
  // Base64 JPEG of the above-the-fold viewport, given to the AI review
  // layer as a vision input — visual clutter, fake urgency banners, and
  // confusing layouts are fundamentally perceptual and don't show up in a
  // DOM-only summary.
  screenshotBase64: string;
  // The same viewport at two pixels for each CSS pixel, for the report's
  // own preview. Null when that capture failed; the one above stands in.
  previewShot: Buffer | null;
  // The first screen at phone width, just as sharp: the picture for a finding
  // about the phone layout as a whole.
  phoneShot: Buffer | null;
  // The same viewport with the consent layer hidden — only when a consent
  // banner was detected. The page a visitor meets is a wall; this is the
  // page. Style-only hide, reverted immediately after capture.
  screenshotBehindConsentBase64?: string;
  // Full-page JPEG buffer used server-side only to crop small per-finding
  // thumbnails (see services/render/cropThumbnail.ts) — not sent to Claude
  // directly (the viewport screenshot above covers that) and not returned
  // to the API caller as-is, so kept as a Buffer rather than base64.
  fullPageScreenshot: Buffer | null;
  // Document-relative (not viewport-relative) bounding boxes for every
  // selector we might need to crop a thumbnail for, keyed by selector.
  boundingBoxes: Record<string, BoundingBox | null>;
  // Precise per-element thumbnails (base64 JPEG) captured directly via
  // Playwright while the page was open, keyed by selector — accurate
  // regardless of scroll architecture. Findings prefer these over
  // full-page crops (see cropThumbnail.ts / routes/scan.ts).
  elementScreenshots: Record<string, string>;
  // Where the element sits in its picture, for the captures that hold more
  // than the element (a small icon with its surroundings).
  elementBoxes: Record<string, PictureBox>;
  // Computed-style metrics for the page's text blocks, evaluated server-side
  // into micro-typography findings (services/typography/analyzeTypography.ts).
  typographyBlocks: TypographyBlock[];
  // Result of a real Tab-through of the page (focus-visibility styles per
  // stop), evaluated server-side into keyboard findings
  // (services/keyboard/analyzeKeyboard.ts).
  keyboardNav: KeyboardNavResult;
  // Signals from a phone-width render pass (horizontal scroll, small tap
  // targets) — evaluated into mobile findings (services/mobile/analyzeMobile).
  mobileSignals: MobileSignals;
  // Manipulative-UX signals (consent-banner choice asymmetry, pre-ticked
  // opt-ins, confirmshaming, urgency claims) — evaluated into dark-pattern
  // findings (services/darkPatterns/analyzeDarkPatterns.ts).
  darkPatternSignals: DarkPatternSignals;
  // Selectors whose findings were measured inside an iframe, mapped to that
  // frame's origin. The capture pass resolves these inside the frame, and the
  // report's picture notes say where the element actually lives.
  frameSelectors: Record<string, string>;
  // Approximation of what a screen reader announces, in reading order —
  // rendered as a playable preview in the widget.
  screenReaderScript: ScreenReaderScript;
  /** Every line read, for the checks on names. The script above is the part shown. */
  screenReaderNames: ScreenReaderScript;
  // Measurements of the page before and after the WCAG text-spacing and
  // 200%-text overrides — evaluated into resize findings
  // (services/textResize/analyzeTextResize.ts).
  textResizeSignals: TextResizeSignals;
  // What a real keyboard does to a modal that was open on arrival — Escape,
  // and where focus sits (services/dialog/analyzeDialogs.ts).
  dialogKeyboard: DialogKeyboardResult[];
  /** Dialogs opened by the scan from a control on the page. Absent when the pass did not run. */
  dialogOpeners?: DialogOpenerResult[];
  /** What opened over the page on hover or focus, and whether Escape closed
   *  it (services/interaction/hoverContent.ts). Absent when it did not run. */
  hoverContent?: HoverContentResult[];
  /** What the manual checks on typed lists, lines that look like headings,
   *  the language of the words, and CAPTCHAs are written from. No finding
   *  reads them. Each is absent when its pass did not run. */
  structure?: StructureSignals;
  languageBlocks?: LanguageBlock[];
  captchas?: CaptchaSignal[];
  /** Fields that left the page, opened a window or moved the focus when changed (3.2.2). */
  inputChange?: InputChangeResult[];
  /** Fields on screen that the finished Tab walk never reached (2.1.1). */
  unreachableFields?: UnreachableField[];
  /** Text that loses its contrast under the pointer or the focus (1.4.3). */
  stateContrast?: StateContrastResult[];
  // How the page answers reduced-motion and forced-colours, measured by
  // asking for them rather than reading the stylesheet
  // (services/motion/analyzeMotion.ts).
  userPreferences: UserPreferenceSignals;
  // Rows where CSS reordering made the tab order disagree with what is on
  // screen (services/readingOrder/analyzeReadingOrder.ts).
  readingOrder: ReadingOrderSignals;
  // Main-content prose and the declared language, for the reading-level
  // advisory (services/readability/analyzeReadability.ts).
  readability: ReadabilitySignals;
  // Pinned boxes measured in a window 256px tall, the vertical half of
  // 1.4.10 (services/reflowHeight/analyzeReflowHeight.ts). Absent when the
  // pass did not finish.
  reflowHeight?: ReflowHeightSignals;
  // Text over pictures and gradients that axe left undecided, measured from
  // the pixels (services/contrast/pixelContrast.ts).
  pixelContrast?: PixelContrastResult[];
  /** Text axe could not decide in the dark or phone run and had decided in the main one. */
  contrastOpenElsewhere?: boolean;
  // Axe run inside menus, accordions and tabs opened one at a time, and the
  // empty-submit test of the page's forms with the network blocked
  // (services/interaction/openAndMeasure.ts). Absent when they did not run.
  openedPanels?: OpenedPanel[];
  formErrors?: FormErrorProbe[];
  // Checks that did not complete on this run, in words a reader understands.
  //
  // Each of these passes catches its own failures and returns empty signals so
  // one broken check can not fail a whole scan. That is right, but it left the
  // report unable to tell "we looked and found nothing" from "we never
  // looked" — and the score counted the second as if it were the first.
  // Measured on moma.org against the deployed service: three identical scans
  // returned 73, 60 and 60 findings, scoring 4, 24 and 24, purely because the
  // keyboard, mobile and text-resize passes ran on one and silently gave up on
  // the others. A site must not look twenty points better because our own
  // checks fell over.
  incompleteChecks: IncompleteCheck[];
}

// Runs inside the browser page context via page.evaluate — must be fully
// self-contained (no closures over outer-scope variables).
function extractDomSignalsInPage({
  overlayMarkerSelectors,
  skipLinkPattern,
}: {
  overlayMarkerSelectors: string[];
  skipLinkPattern: string;
}): DomSignals {
  function cssPath(el: Element): string {
    // CSS.escape, because an id is not automatically a valid CSS identifier.
    // Generated markup routinely produces ids starting with a digit, and
    // "#6a67b23825139" is a syntax error rather than a selector — every
    // querySelector for it throws. Nothing downstream could resolve those
    // elements, so a consent dialog with a hashed id was reported with no
    // screenshot and no measurable box, and the failure was silent because
    // each caller catches and carries on.
    //
    // Six steps is where a path stops only if it already names one element.
    // A six-step path has no anchor ("div > div > picture > img"), so on a
    // page of repeated cards it matched several, and every lookup after this
    // one takes the first: the report then pictured a different card from the
    // one it was describing. Longer until it is unique, and a duplicated id
    // does not count as naming anything. The other copies of this function do
    // the same.
    if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length < 2) return `#${CSS.escape(el.id)}`;
    const parts: string[] = [];
    let node: Element | null = el;
    while (node && node.nodeType === 1 && (parts.length < 6 || document.querySelectorAll(parts.join(" > ")).length > 1)) {
      let selector = node.tagName.toLowerCase();
      const currentTag = node.tagName;
      const parent: Element | null = node.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((c: Element) => c.tagName === currentTag);
        if (siblings.length > 1) {
          const index = siblings.indexOf(node) + 1;
          selector += `:nth-of-type(${index})`;
        }
      }
      parts.unshift(selector);
      node = parent;
    }
    return parts.join(" > ");
  }

  function accessibleName(el: Element): string {
    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel) return ariaLabel.trim();
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) {
      const text = labelledBy
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
        .join(" ")
        .trim();
      if (text) return text;
    }
    return (el.textContent ?? "").trim();
  }

  const headingTree = Array.from(document.querySelectorAll("h1, h2, h3, h4, h5, h6")).map((h) => ({
    level: Number(h.tagName[1]),
    text: (h.textContent ?? "").trim().slice(0, 200),
    selector: cssPath(h),
  }));

  // In the order a browser names a landmark. aria-label alone called two menus
  // unnamed when each pointed at its own heading with aria-labelledby.
  function landmarkName(el: Element): string | null {
    const byId = (el.getAttribute("aria-labelledby") ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
      .join(" ")
      .trim();
    return byId || el.getAttribute("aria-label")?.trim() || el.getAttribute("title")?.trim() || null;
  }

  const landmarkSelectors =
    "header, nav, main, footer, aside, [role=banner], [role=navigation], [role=main], [role=contentinfo], [role=complementary]";
  const landmarks = Array.from(document.querySelectorAll(landmarkSelectors)).map((el) => ({
    role: el.getAttribute("role") ?? el.tagName.toLowerCase(),
    label: landmarkName(el),
    selector: cssPath(el),
  }));

  // Capped: real e-commerce pages can have hundreds of images/links in
  // product grids — uncapped arrays would bloat the Claude context payload
  // and blow up the number of element thumbnails captured per scan.
  const tables = Array.from(document.querySelectorAll("table"))
    .filter((t) => !/^(presentation|none)$/i.test(t.getAttribute("role") ?? "") && t.getClientRects().length > 0)
    .slice(0, 20)
    .map((t) => {
      // The table's own rows and cells. A nested table's were counted as its
      // parent's, which made a page laid out in tables look like a grid.
      const ownRows = Array.from(t.querySelectorAll("tr")).filter((r) => r.closest("table") === t);
      const ownCells = ownRows.flatMap((r) => Array.from(r.children));
      const rows = ownRows.length;
      const cols = Math.max(0, ...ownRows.map((r) => r.children.length));
      return {
        selector: cssPath(t),
        rows,
        cols,
        hasHeaderCells: t.querySelector("th, [role=columnheader], [role=rowheader]") !== null,
        hasCaption: t.querySelector("caption") !== null || t.hasAttribute("aria-label") || t.hasAttribute("aria-labelledby"),
        textCells: ownCells.filter((c) => c.tagName === "TD" && (c.textContent ?? "").trim().length > 0).length,
        holdsLayout:
          t.querySelector("table, input, select, textarea, button") !== null ||
          ownCells.some((c) => c.querySelector("h1, h2, h3, h4, h5, h6, ul, ol, section, article") !== null || c.querySelectorAll("p").length > 1),
      };
    });

  // Filtered before it is cut to eight: on a page with a table of contents
  // the skip link was often the ninth in-page link and was never looked at.
  const skipLinkWords = new RegExp(skipLinkPattern, "i");
  const skipLinks = Array.from(document.querySelectorAll('a[href^="#"]'))
    .filter((a) => skipLinkWords.test((a.textContent ?? "") + " " + (a.getAttribute("aria-label") ?? "")))
    .slice(0, 8)
    .map((a) => {
      const id = (a.getAttribute("href") ?? "").slice(1);
      // The browser tries the fragment as written, then percent-decoded, so
      // "#%C3%BCber" reaches id="über". An empty fragment and #top are valid
      // addresses for the top of the page.
      let decoded = id;
      try { decoded = decodeURIComponent(id); } catch { /* Not percent-encoded. */ }
      const targetExists =
        id === "" ||
        id.toLowerCase() === "top" ||
        [id, decoded].some((x) => document.getElementById(x) !== null || document.querySelector(`a[name="${CSS.escape(x)}"]`) !== null);
      return { selector: cssPath(a), href: a.getAttribute("href") ?? "", text: (a.textContent ?? "").trim().slice(0, 60), targetExists };
    });

  const images = Array.from(document.querySelectorAll("img"))
    .slice(0, 40)
    .map((img) => ({
      selector: cssPath(img),
      alt: img.hasAttribute("alt") ? img.getAttribute("alt") : null,
      src: img.getAttribute("src") ?? "",
      inLink: img.closest("a[href], button") !== null,
    }));

  // Every link's accessible text, kept separately from interactiveElements.
  // That list is capped at 60 because it goes to Claude, and a nav-heavy page
  // exhausts the cap long before reaching the "Read more" links in the body —
  // so the vague-link-text check (WCAG 2.4.4) could only ever see the top of
  // the page. This one stays server-side, so it can afford to be complete.
  const linkTexts = Array.from(document.querySelectorAll("a[href]"))
    .slice(0, 300)
    .map((el) => ({
      selector: cssPath(el),
      text: accessibleName(el),
      href: el.getAttribute("href") ?? "",
    }));

  const interactiveElements = Array.from(document.querySelectorAll("a[href], button"))
    .slice(0, 60)
    .map((el) => {
      const name = accessibleName(el);
      return {
        type: el.tagName.toLowerCase() === "a" ? "link" : "button",
        selector: cssPath(el),
        accessibleName: name,
        href: el.tagName.toLowerCase() === "a" ? (el.getAttribute("href") ?? undefined) : undefined,
        hasVisibleText: (el.textContent ?? "").trim().length > 0,
      };
    });

  const readForm = (form: Element, members: Element[]) => {
    const fields = members.map((field) => {
      const id = field.getAttribute("id");
      const explicitLabel = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
      const wrappingLabel = field.closest("label");
      const label = explicitLabel ?? wrappingLabel;
      return {
        selector: cssPath(field),
        type: field.getAttribute("type") ?? field.tagName.toLowerCase(),
        accessibleLabel: label ? (label.textContent ?? "").trim() : null,
        hasProgrammaticLabel: Boolean(label) || field.hasAttribute("aria-label") || field.hasAttribute("aria-labelledby"),
        name: field.getAttribute("name"),
        autocomplete: field.getAttribute("autocomplete"),
        required: field.hasAttribute("required") || field.getAttribute("aria-required") === "true",
        title: field.getAttribute("title"),
        placeholder: field.getAttribute("placeholder"),
        // Visible text right before the field — a designer's label that was
        // never wired up with for/id. 3.3.2 asks for labels or instructions
        // to EXIST; a visible one satisfies it even while 1.3.1 and 4.1.2
        // rightly complain about the missing programmatic tie. Without this
        // fact the placeholder rule failed 3.3.2 on forms whose labels were
        // there for everyone to see.
        hasAdjacentText: (() => {
          // A <label for> that names ANOTHER field is that field's label,
          // not this one's — the ground-truth page put an unlabelled field
          // beside a labelled one and the rule accepted the neighbour's
          // label. Same for a label wrapping another control.
          const isOthersLabel = (el: Element | null) =>
            !!el && el.tagName === "LABEL" && (
              (el.getAttribute("for") && el.getAttribute("for") !== field.id) ||
              (!el.getAttribute("for") && el.querySelector("input, select, textarea") && !el.contains(field))
            );
          // Words, not characters: an emoji is two code units, and a "🔍"
          // button beside the field passed as its label.
          const isLabelText = (t: string) => /\p{L}{2,}/u.test(t) && t.length <= 60;
          const prev = field.previousElementSibling;
          const prevText = prev && !isOthersLabel(prev) ? (prev.textContent ?? "").trim() : "";
          if (isLabelText(prevText)) return true;
          const parentPrev = field.parentElement?.previousElementSibling;
          const ppText = parentPrev && !isOthersLabel(parentPrev) ? (parentPrev.textContent ?? "").trim() : "";
          return isLabelText(ppText);
        })(),
        visible:
          field.getClientRects().length > 0 &&
          getComputedStyle(field).visibility !== "hidden" &&
          field.getAttribute("type") !== "hidden",
      };
    });

    const errorMessages = Array.from(
      form.querySelectorAll('[class*="error" i], [role="alert"], [aria-invalid="true"] ~ *')
    ).map((el) => {
      const describedByTarget = document.querySelector(`[aria-describedby~="${el.id}"]`);
      return {
        selector: cssPath(el),
        text: (el.textContent ?? "").trim().slice(0, 200),
        isAssociatedWithField: Boolean(el.id && describedByTarget),
      };
    });

    return { selector: cssPath(form), fields, errorMessages };
  };
  const FIELDS = "input, select, textarea";
  const forms = Array.from(document.querySelectorAll("form")).map((form) => readForm(form, Array.from(form.querySelectorAll(FIELDS))));

  // Three of the US federal test pages for form errors have no <form> at all.
  // The nearest box that also holds a button is taken for one, within two
  // steps of the field's own and never the page itself or its header: a language menu beside a
  // menu button is not a form. A search field is left alone, as in a form.
  const hasLooseButton = (box: Element) =>
    Array.from(box.querySelectorAll('button, [role="button"], input[type="button"], input[type="submit"]')).some((b) => !b.closest("form"));
  const looseGroups = new Map<Element, Element[]>();
  for (const field of Array.from(document.querySelectorAll(FIELDS))) {
    if ((field as HTMLInputElement).form || field.closest('form, [role="search"], search, header, nav, footer')) continue;
    if (/^(hidden|search|button|submit|reset|image)$/i.test(field.getAttribute("type") ?? "") || field.getClientRects().length === 0) continue;
    let box = field.parentElement;
    for (let i = 0; box && i < 2 && !hasLooseButton(box); i++) box = box.parentElement;
    if (!box || box.matches("body, main, html") || !hasLooseButton(box)) continue;
    // A box inside a box already taken is the same form.
    const known = Array.from(looseGroups.keys()).find((k) => k.contains(field));
    const at = known ?? box;
    looseGroups.set(at, [...(looseGroups.get(at) ?? []), field]);
  }
  const looseForms = Array.from(looseGroups).slice(0, 4).map(([box, members]) => readForm(box, members));

  const focusable = Array.from(
    document.querySelectorAll(
      'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
    )
  ).slice(0, 25);
  const focusOrderSample = focusable.map((el) => cssPath(el));

  // Elements with a running CSS animation, legacy <marquee>, or autoplaying
  // media — concrete signal for the AI layer to judge whether motion is
  // "properly built" (pausable, finite, respects reduced-motion) vs. an
  // uncontrollable auto-looping distraction.
  const candidateSelector =
    "*, marquee, video[autoplay], audio[autoplay]";
  const animatedElements = Array.from(document.querySelectorAll(candidateSelector))
    .filter((el) => {
      if (el.tagName === "MARQUEE") return true;
      if ((el.tagName === "VIDEO" || el.tagName === "AUDIO") && el.hasAttribute("autoplay")) return true;
      const cs = getComputedStyle(el);
      return cs.animationName !== "none" && cs.animationName !== "";
    })
    .slice(0, 20)
    .map((el) => {
      const cs = getComputedStyle(el);
      const isAutoplayMedia =
        (el.tagName === "VIDEO" || el.tagName === "AUDIO") && el.hasAttribute("autoplay");
      return {
        selector: cssPath(el),
        tag: el.tagName.toLowerCase(),
        animationName: el.tagName === "MARQUEE" ? "marquee-scroll" : cs.animationName,
        animationIterationCount: el.tagName === "MARQUEE" ? "infinite" : cs.animationIterationCount,
        isAutoplayMedia,
        hasPauseControls: isAutoplayMedia ? el.hasAttribute("controls") : false,
      };
    });

  // Capped like every other list collected here. A page with more than
  // twenty players has a pattern, not twenty separate problems, and the
  // analyzer reports the count either way.
  const mediaElements = Array.from(document.querySelectorAll("video, audio"))
    .slice(0, 20)
    .map((el) => {
      const media = el as HTMLMediaElement;
      return {
        selector: cssPath(el),
        tag: el.tagName.toLowerCase() as "video" | "audio",
        trackKinds: Array.from(el.querySelectorAll("track")).map(
          (t) => t.getAttribute("kind") ?? "subtitles" // the HTML default
        ),
        muted: media.hasAttribute("muted") || media.muted,
        hasControls: el.hasAttribute("controls"),
        label:
          el.getAttribute("aria-label") ??
          el.getAttribute("title") ??
          "",
      };
    });

  // Players that live inside an iframe. We cannot see whether the video
  // playing in one has captions — the document belongs to the provider, not
  // the page — so these are counted and named, never judged.
  const EMBED_HOSTS: Array<[RegExp, string]> = [
    [/(?:^|\.)youtube(?:-nocookie)?\.com$|(?:^|\.)youtu\.be$/i, "YouTube"],
    [/(?:^|\.)vimeo\.com$/i, "Vimeo"],
    [/(?:^|\.)wistia\.(?:com|net)$/i, "Wistia"],
    [/(?:^|\.)loom\.com$/i, "Loom"],
    [/(?:^|\.)dailymotion\.com$/i, "Dailymotion"],
    [/(?:^|\.)brightcove\.(?:com|net)$/i, "Brightcove"],
    [/(?:^|\.)soundcloud\.com$/i, "SoundCloud"],
    [/(?:^|\.)spotify\.com$/i, "Spotify"],
  ];
  const mediaEmbeds = Array.from(document.querySelectorAll("iframe[src]"))
    .map((el) => {
      let host = "";
      try {
        host = new URL((el as HTMLIFrameElement).src, location.href).hostname;
      } catch {
        return null;
      }
      const match = EMBED_HOSTS.find(([re]) => re.test(host));
      // A named provider, or a player this page hosts itself. The list above
      // covers the big eight and missed every broadcaster and publisher
      // running its own player — measured on bbc.co.uk/news, which is full
      // of video and reported none.
      //
      // The fallback keys on the permissions an iframe asks for rather than
      // its URL. A video player requests fullscreen or autoplay; the embeds
      // that would otherwise be swept up here — maps, posts, comment
      // widgets — ask for neither, and a map reported as an uncaptioned
      // video is worse than the video being missed.
      if (!match) {
        const allow = (el.getAttribute("allow") ?? "").toLowerCase();
        const fullscreen =
          /fullscreen|autoplay/.test(allow) || el.hasAttribute("allowfullscreen");
        if (!fullscreen) return null;
        return { selector: cssPath(el), provider: host, title: el.getAttribute("title") ?? "" };
      }
      return {
        selector: cssPath(el),
        provider: match[1],
        title: el.getAttribute("title") ?? "",
        src: (el as HTMLIFrameElement).src.slice(0, 300),
      };
    })
    .filter((e): e is { selector: string; provider: string; title: string; src: string } => e !== null)
    .slice(0, 20);

  // Navigation landmarks first, header only as a fallback: a great many
  // sites still wrap their menu in a bare <header> with no nav landmark, and
  // skipping those would leave this check silent on exactly the templates
  // most likely to be inconsistent.
  const navScopes = Array.from(
    document.querySelectorAll('nav, [role="navigation"]')
  );
  const scopes = navScopes.length > 0 ? navScopes : Array.from(document.querySelectorAll("header"));
  const navSeen = new Set<string>();
  const navigation: Array<{ text: string; href: string }> = [];
  for (const scope of scopes) {
    for (const a of Array.from(scope.querySelectorAll("a[href]"))) {
      if (navigation.length >= 40) break;
      const link = a as HTMLAnchorElement;
      // The resolved URL, minus the fragment: /about and /about#top are the
      // same destination, and a menu that differs only by anchor is not an
      // inconsistency anybody experiences.
      let href = "";
      try {
        const u = new URL(link.href, location.href);
        u.hash = "";
        href = u.toString();
      } catch {
        continue;
      }
      const text = (link.getAttribute("aria-label") ?? link.textContent ?? "")
        .replace(/\s+/g, " ")
        .trim();
      if (!text || navSeen.has(href)) continue;
      navSeen.add(href);
      navigation.push({ text, href });
    }
  }

  const probe = (window as unknown as {
    __a11yListeners?: {
      globals: Record<string, number>;
      pointerTargets: Array<{ el: Element; down: boolean; up: boolean }>;
      changeTargets: Element[];
    };
  }).__a11yListeners;

  // Two signals, both narrow on purpose. 3.2.2 is about a control that
  // changes your context the instant you set its value, and the honest
  // trouble is that most controls reacting to change are perfectly ordinary
  // — a filter that repaints a list below it breaks nothing. Reporting every
  // select with a change handler would put a row on nearly every site and
  // teach the reader to skip this one.
  const actsOnChangeSet = new Set<string>();

  // 1. The handler says so itself. An inline onchange that submits, or sets
  //    location, is the behaviour written down in the markup — no inference.
  const ACTS = /\b(submit|location|\.href|window\.open|\.click\(\))/i;
  for (const el of Array.from(document.querySelectorAll("[onchange], [oninput]"))) {
    const code = (el.getAttribute("onchange") ?? "") + ";" + (el.getAttribute("oninput") ?? "");
    if (ACTS.test(code)) actsOnChangeSet.add(cssPath(el));
  }

  // 2. A select that reacts to change, inside a form with no way to submit
  //    it. The missing submit button is what makes this the auto-submit
  //    menu rather than an ordinary filter: if choosing an option is the
  //    only way to send the form, choosing one must be sending it.
  for (const el of probe?.changeTargets ?? []) {
    if (!el.isConnected || el.tagName !== "SELECT") continue;
    const form = (el as HTMLSelectElement).form;
    if (!form) continue;
    if (form.querySelector('button:not([type="button"]), input[type="submit"], input[type="image"]')) {
      continue;
    }
    actsOnChangeSet.add(cssPath(el));
  }
  const listeners = {
    motion: Boolean(probe?.globals.devicemotion || probe?.globals.deviceorientation),
    keyboardGlobal: Boolean(probe?.globals.keydown || probe?.globals.keypress),
    gestures: Boolean(probe?.globals.gestureListeners),
    pressWithoutRelease: (probe?.pointerTargets ?? [])
      .filter((e) => e.down && !e.up && e.el.isConnected)
      .slice(0, 20)
      .map((e) => cssPath(e.el)),
    actsOnChange: Array.from(actsOnChangeSet).slice(0, 20),
  };

  // aria-live="off" is an explicit opt-out and is not a place anything gets
  // announced, so it does not count.
  const liveRegions = Array.from(
    document.querySelectorAll(
      '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"], output'
    )
  ).length;

  // The lock has a shape: an orientation media query whose body rotates the
  // page back, or hides it and shows a "please rotate" panel instead. A
  // query that merely adjusts a layout is the normal, good use of one, so
  // the rule text has to say more than "orientation" to count.
  let orientationLock = false;
  try {
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules ?? [])) {
          if (!(rule instanceof CSSMediaRule)) continue;
          if (!/orientation\s*:/i.test(rule.conditionText ?? "")) continue;
          const body = Array.from(rule.cssRules ?? [])
            .map((r) => r.cssText)
            .join(" ");
          if (/transform\s*:[^;]*rotate|display\s*:\s*none/i.test(body)) {
            orientationLock = true;
            break;
          }
        }
      } catch {
        // Cross-origin sheet — unreadable, and not ours to judge.
      }
      if (orientationLock) break;
    }
  } catch {
    orientationLock = false;
  }

  // iframe and frame are excluded: there, title is the accessible name and
  // the right thing to have. Same for anything where the title is doing the
  // naming because nothing else does — flagging those would be telling a
  // page to remove the only name an element has.
  const titleTooltips = Array.from(document.querySelectorAll("[title]")).filter((el) => {
    const tag = el.tagName.toLowerCase();
    if (tag === "iframe" || tag === "frame" || tag === "svg" || tag === "title") return false;
    const title = (el.getAttribute("title") ?? "").trim();
    if (!title) return false;
    // A title that duplicates the element's own text is a tooltip, not a
    // name. A title on an element with no text at all is carrying the name.
    const text = (el.textContent ?? "").trim();
    const labelled =
      el.hasAttribute("aria-label") || el.hasAttribute("aria-labelledby");
    return text.length > 0 || labelled;
  }).length;

  const SCRIPTS: Array<[string, RegExp]> = [
    ["latin", /[A-Za-z\u00C0-\u024F]/],
    ["cyrillic", /[\u0400-\u04FF]/],
    ["greek", /[\u0370-\u03FF]/],
    ["arabic", /[\u0600-\u06FF]/],
    ["hebrew", /[\u0590-\u05FF]/],
    ["cjk", /[\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/],
    ["devanagari", /[\u0900-\u097F]/],
  ];
  const LANG_SCRIPT: Record<string, string> = {
    en: "latin", fr: "latin", de: "latin", es: "latin", it: "latin", pt: "latin",
    nl: "latin", pl: "latin", sv: "latin", da: "latin", no: "latin", fi: "latin",
    cs: "latin", tr: "latin", vi: "latin", id: "latin", ms: "latin", ro: "latin",
    ru: "cyrillic", uk: "cyrillic", bg: "cyrillic", sr: "cyrillic",
    el: "greek", ar: "arabic", fa: "arabic", ur: "arabic", he: "hebrew",
    zh: "cjk", ja: "cjk", ko: "cjk", hi: "devanagari", mr: "devanagari",
  };
  const pageLang = (document.documentElement.getAttribute("lang") ?? "")
    .slice(0, 2)
    .toLowerCase();
  const expected = LANG_SCRIPT[pageLang];

  let unmarkedScripts = 0;
  if (expected) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set<Element>();
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const text = (node.textContent ?? "").trim();
      // Short runs are names, codes and stray glyphs, not passages.
      if (text.length < 12) continue;
      const el = node.parentElement;
      if (!el || seen.has(el)) continue;
      // Already declared — the page is doing the right thing here.
      if (el.closest("[lang]") !== document.documentElement) continue;
      // The dominant script of the run, by how many letters each matches.
      let best = ""; let bestCount = 0;
      for (const [name, re] of SCRIPTS) {
        const g = new RegExp(re.source, "g");
        const n = (text.match(g) ?? []).length;
        if (n > bestCount) { bestCount = n; best = name; }
      }
      // Half the run has to be in the other script, so a quoted word or a
      // brand name does not make a passage foreign.
      if (best && best !== expected && bestCount >= text.length / 2) {
        seen.add(el);
        unmarkedScripts += 1;
      }
    }
  }

  let metaRefreshSeconds: number | null = null;
  {
    const meta = document.querySelector('meta[http-equiv="refresh" i][content]');
    const raw = meta?.getAttribute("content") ?? "";
    const secs = Number.parseFloat(raw.split(";")[0].trim());
    // Zero is an immediate redirect, which is a routing decision rather than
    // a time limit anybody experiences — there is nothing to extend. Only a
    // delay somebody could be reading through counts.
    if (Number.isFinite(secs) && secs > 0) metaRefreshSeconds = secs;
  }

  // Script addresses and overlay widget elements, for the overlay note.
  //
  // document.scripts and not the network log: a script a tag manager
  // injected is a <script> element like any other by the time this runs
  // (after load, the network pause and axe), and the element is what an
  // owner can find in their own page source or tag manager and remove.
  // Scripts inside iframes are another document and are not read.
  //
  // The query string and fragment go here, before anything leaves the
  // page. They carry account keys and cache stamps; the vendor is
  // recognised by host and path, and the reader is shown host and path.
  // A data: or blob: script is skipped: it has no host to recognise
  // anything by and its "address" is the script itself. file: is kept so
  // the fixture test can see this collector read a real page's scripts;
  // the evaluator names nobody from a file: address.
  const overlay: { scriptSrcs: string[]; markers: string[] } = { scriptSrcs: [], markers: [] };
  {
    const seenSrc = new Set<string>();
    for (const el of Array.from(document.scripts)) {
      // A guard, not a measured limit: it stops a pathological page from
      // growing the payload without end. Nobody has counted what a heavy
      // real page carries; raise it if a real page is ever cut short.
      if (overlay.scriptSrcs.length >= 400) break;
      if (!el.src) continue;
      try {
        const u = new URL(el.src, location.href);
        if (u.protocol !== "https:" && u.protocol !== "http:" && u.protocol !== "file:") continue;
        const clean = `${u.protocol}//${u.host}${u.pathname}`.slice(0, 300);
        if (seenSrc.has(clean)) continue;
        seenSrc.add(clean);
        overlay.scriptSrcs.push(clean);
      } catch {
        // An address that does not parse names nobody.
      }
    }
    for (const sel of overlayMarkerSelectors ?? []) {
      try {
        // Light DOM only, on purpose: every marker in the table is the
        // element a vendor's script appends to the page's own document.
        if (document.querySelector(sel)) overlay.markers.push(sel);
      } catch {
        // A selector this browser rejects is a marker not found.
      }
    }
  }

  let respectsReducedMotion = false;
  try {
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules ?? [])) {
          if (
            rule instanceof CSSMediaRule &&
            /prefers-reduced-motion/i.test(rule.conditionText ?? "")
          ) {
            respectsReducedMotion = true;
            break;
          }
        }
      } catch {
        // Cross-origin stylesheet — cssRules access throws, skip it.
      }
      if (respectsReducedMotion) break;
    }
  } catch {
    // Ignore — leave as false.
  }

  // Modal / pop-up dialogs: cookie banners, newsletter overlays, age gates.
  // Two ways in — an explicit dialog (role or <dialog>), or a heuristic
  // overlay (fixed/absolute, high z-index, covering the viewport, or with a
  // modal-ish class/id) that carries interactive content.
  const dialogEls = new Set<Element>();
  document
    .querySelectorAll('[role="dialog"], [role="alertdialog"], dialog')
    .forEach((el) => dialogEls.add(el));

  const MODAL_HINT = /modal|popup|pop-up|dialog|overlay|lightbox|cookie|consent|gdpr|newsletter|subscribe|age[-\s]?gate/i;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("div, section, aside"))) {
    if (dialogEls.size > 40) break;
    try {
      const cs = getComputedStyle(el);
      if (cs.position !== "fixed" && cs.position !== "absolute") continue;
      if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 200 || rect.height < 120) continue;
      const z = parseInt(cs.zIndex, 10);
      const hintMatch = MODAL_HINT.test(`${el.className} ${el.id}`);
      const coversViewport =
        rect.width >= window.innerWidth * 0.5 && rect.height >= window.innerHeight * 0.3;
      const highLayer = Number.isFinite(z) && z >= 100;
      // Require a real modal signal AND some interactive content, so we don't
      // flag sticky headers, hero sections, or decorative overlays.
      if (!((hintMatch && highLayer) || (coversViewport && highLayer))) continue;
      if (!el.querySelector("button, a[href], input, [role='button']")) continue;
      dialogEls.add(el);
    } catch {
      // one bad element shouldn't stop detection
    }
  }

  function meaningfulCloseName(ctrl: Element): { present: boolean; hasAccessibleName: boolean } {
    const aria = (ctrl.getAttribute("aria-label") ?? ctrl.getAttribute("title") ?? "").trim();
    const labelledBy = ctrl.getAttribute("aria-labelledby");
    const text = (ctrl.textContent ?? "").trim();
    // A real name is an aria label, an aria-labelledby reference, or visible
    // text with an actual word — a bare "×"/"X" glyph does not count.
    const hasAccessibleName = Boolean(aria) || Boolean(labelledBy) || /[a-z]{3,}/i.test(text);
    return { present: true, hasAccessibleName };
  }

  const dialogs = Array.from(dialogEls)
    .slice(0, 8)
    .map((el) => {
      const role = el.getAttribute("role") ?? "";
      const isNativeDialog = el.tagName.toLowerCase() === "dialog";
      // A reference is a name only when it resolves to words. aria-labelledby
      // pointing at an id that is not in the document names nothing, and
      // counting the attribute alone passed exactly that (tinder.com's
      // Create account dialog).
      const labelledByText = (el.getAttribute("aria-labelledby") ?? "")
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => (document.getElementById(id)?.textContent ?? "").trim())
        .join(" ")
        .trim();
      const hasAccessibleName =
        !!(el.getAttribute("aria-label") ?? "").trim() ||
        !!labelledByText ||
        !!(el.getAttribute("title") ?? "").trim();
      const ariaModal = el.getAttribute("aria-modal") === "true";
      const cs = getComputedStyle(el);
      const looksLikeModalOverlay = cs.position === "fixed" || cs.position === "absolute";

      // Find a close-like control inside the dialog.
      let closeControl: { present: boolean; hasAccessibleName: boolean } | null = null;
      const controls = Array.from(el.querySelectorAll('button, [role="button"], a[href]'));
      for (const ctrl of controls) {
        const hay = `${ctrl.getAttribute("aria-label") ?? ""} ${ctrl.getAttribute("title") ?? ""} ${(ctrl.textContent ?? "").trim()}`;
        // The close control, in the languages this report is read in. An
        // English-only match meant a German banner's "Schließen" was not
        // recognised as a close control at all, so the dialog was reported as
        // having no way out when it plainly had one.
        if (
          /(?<!\p{L})(close|dismiss|no thanks|not now|schlie(ß|ss)en|fermer|sluiten|cerrar|chiudi|fechar|zamknij|st\u00e4ng|lukke?|sulje)(?!\p{L})/iu.test(hay) ||
          /✕|✖|⨯|╳|^\s*[x×]\s*$/i.test(hay)
        ) {
          closeControl = meaningfulCloseName(ctrl);
          break;
        }
      }

      return {
        selector: cssPath(el),
        role,
        isNativeDialog,
        hasAccessibleName,
        ariaModal,
        looksLikeModalOverlay,
        closeControl,
        // Read here, at load, and nowhere later. The keyboard walk blurs the
        // page and presses Tab dozens of times, so by the end of the scan
        // this answer is about our own instrumentation rather than the site:
        // measured after the walk, a correct dialog reported focus outside it
        // and a focus-trapping one reported focus inside, both backwards.
        hasFocusInside: (() => {
          // Same shadow-host problem as the keyboard walk: contains() is false
          // for a node living in a shadow tree, and the host is what
          // activeElement hands back.
          let active: Element | null = document.activeElement;
          while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
          return !!active && active !== document.body && el.contains(active);
        })(),
        // Whether this dialog was actually on screen when the page settled.
        //
        // The heuristic overlay path below already required visibility, but
        // the explicit path above takes every [role="dialog"] and <dialog> in
        // the document, and a site commonly ships several that stay hidden
        // until something opens them. Those were being reported as pop-ups
        // the visitor meets, counted in "(4 pop-ups)", and picked as the
        // element to photograph — which is why a finding could arrive with no
        // picture and nothing to identify it by.
        visible: (() => {
          try {
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden") return false;
            if (parseFloat(cs.opacity) === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width > 1 && r.height > 1;
          } catch (e) {
            return false;
          }
        })(),
      };
    });

  // Components a person has to operate by keyboard (see DomSignals.widgets).
  // Six of a kind at most: a page with thirty accordions has one pattern to
  // test, and the count of the rest adds nothing a tester can act on.
  const WIDGETS_PER_KIND = 6;
  const widgets: NonNullable<DomSignals["widgets"]> = [];
  const widgetSeen = new Set<Element>();
  const rendered = (el: Element) => el.getClientRects().length > 0;
  const widgetLabel = (el: Element) =>
    (
      el.getAttribute("aria-label") ??
      (el.getAttribute("aria-labelledby") ?? "")
        .split(/\s+/)
        .map((id) => (id ? (document.getElementById(id)?.textContent ?? "") : ""))
        .join(" ")
        .trim()
    ) ||
    (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60) ||
    (el.getAttribute("title") ?? "");
  const addWidgets = (kind: NonNullable<DomSignals["widgets"]>[number]["kind"], selector: string, outermostOnly = false) => {
    let matches: Element[] = [];
    try {
      // Never the page itself: a class on <body> that happens to contain
      // the word is a theme's flag, not a component.
      matches = Array.from(document.querySelectorAll(selector)).filter(
        (el) => el !== document.body && el !== document.documentElement
      );
    } catch {
      return;
    }
    let taken = 0;
    for (const el of matches) {
      if (taken >= WIDGETS_PER_KIND) break;
      if (widgetSeen.has(el) || !rendered(el)) continue;
      // A carousel library marks the wrapper and every layer inside it; the
      // wrapper is the component.
      if (outermostOnly && matches.some((other) => other !== el && other.contains(el))) continue;
      widgetSeen.add(el);
      widgets.push({ selector: cssPath(el), kind, label: widgetLabel(el).slice(0, 60) });
      taken += 1;
    }
  };
  addWidgets("tabs", '[role="tablist"]');
  // What opens a dialog: the ARIA way, the native ways, and the attribute
  // the common CSS frameworks read.
  addWidgets(
    "dialog-trigger",
    '[aria-haspopup="dialog"], [popovertarget], [commandfor], [data-bs-toggle="modal"], [data-toggle="modal"], [data-micromodal-trigger], [data-a11y-dialog-show]'
  );
  addWidgets("menu", '[role="menubar"], [aria-haspopup="menu"], [aria-haspopup="true"], [data-bs-toggle="dropdown"], [data-toggle="dropdown"]');
  // A button in the header or the navigation that reports an expanded state
  // is the menu button of a collapsed menu.
  addWidgets("menu", "nav button[aria-expanded], header button[aria-expanded], [role='navigation'] button[aria-expanded]");
  addWidgets("combobox", '[role="combobox"], input[list], [aria-autocomplete]');
  addWidgets("slider", '[role="slider"]');
  addWidgets(
    "carousel",
    '[aria-roledescription="carousel" i], [class~="carousel"], [class~="swiper"], [class~="slick-slider"], [class~="splide"], [class~="glide"], [class~="flickity-enabled"], [class~="owl-carousel"], [class~="keen-slider"], [class~="embla"], [class*="carousel" i], [class*="slideshow" i]',
    true
  );
  addWidgets("disclosure", "button[aria-expanded], [role='button'][aria-expanded], details > summary");

  const allPageLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"));
  const pageLinksNotRead = Math.max(0, allPageLinks.length - 300);
  const pageLinks = allPageLinks
    .slice(0, 300)
    .map((a) => ({
      href: a.getAttribute("href") ?? "",
      text: (a.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 80),
    }))
    .filter((l) => l.href && !l.href.startsWith("#") && !/^(javascript|mailto|tel):/i.test(l.href));

  return {
    pageTitle: document.title,
    headingTree,
    landmarks,
    images,
    tables,
    skipLinks,
    interactiveElements,
    forms,
    ...(looseForms.length > 0 ? { looseForms } : {}),
    linkTexts,
    focusOrderSample,
    animatedElements,
    respectsReducedMotion,
    mediaElements,
    mediaEmbeds,
    navigation,
    listeners,
    liveRegions,
    orientationLock,
    titleTooltips,
    unmarkedScripts,
    metaRefreshSeconds,
    overlay,
    pageLinks,
    pageLinksNotRead,
    dialogs,
    widgets,
  };
}

// Runs inside the browser page context via page.evaluate — must be fully
// self-contained. Some sites keep the real document short (often
// `overflow: hidden` on <body>/<html>) and put all their actual content
// inside a nested `overflow: auto` container with a capped height —
// perfectly normal box-model layout, just clipped from view rather than
// flowing the document taller. Playwright's fullPage screenshot only ever
// captures the document's own scrollHeight, so that real content silently
// falls outside the image. Stripping the clip lets it reflow to its full
// height before we measure or screenshot anything, so bounding boxes and
// the full-page capture both agree on where content actually ends up.
// (This can't help genuine transform-driven "virtual scroll" — there the
// content's real box-model position never changes, only its rendered
// transform does — cropElementThumbnail's overflow guard still catches
// those cases.)
function neutralizeScrollClippingInPage(): void {
  try {
    // The page's own sideways overflow, kept before it is overwritten: the
    // 320px reflow pass needs it to know whether the page could scroll
    // sideways at all, and after this function every page reads "visible".
    // A window property, not an attribute, so no markup check sees it.
    (window as unknown as { __a11yOwnOverflowX?: { html: string; body: string } }).__a11yOwnOverflowX = {
      html: getComputedStyle(document.documentElement).overflowX,
      body: getComputedStyle(document.body).overflowX,
    };
    document.documentElement.style.setProperty("overflow", "visible", "important");
    document.body.style.setProperty("overflow", "visible", "important");
    document.body.style.setProperty("height", "auto", "important");

    const all = Array.from(document.querySelectorAll<HTMLElement>("*"));
    for (const el of all) {
      try {
        if (el.scrollHeight <= el.clientHeight + 40) continue;
        const overflowY = getComputedStyle(el).overflowY;
        if (overflowY !== "auto" && overflowY !== "scroll") continue;
        el.style.setProperty("overflow", "visible", "important");
        el.style.setProperty("max-height", "none", "important");
        el.style.setProperty("height", "auto", "important");
      } catch {
        // One misbehaving element shouldn't stop the rest from being fixed up.
      }
    }
  } catch {
    // Best-effort only — a failure here just means we fall back to
    // whatever Playwright's own fullPage detection would have captured.
  }
}

// Runs inside the browser page context via page.evaluate — must be fully
// self-contained. Returns document-relative (not viewport-relative)
// bounding boxes so they map correctly onto a full-page screenshot
// regardless of scroll position at capture time.
function collectBoundingBoxesInPage(selectors: string[]): Record<string, BoundingBox | null> {
  const result: Record<string, BoundingBox | null> = {};
  for (const sel of selectors) {
    if (sel in result) continue;
    try {
      const el = document.querySelector(sel);
      if (!el) {
        result[sel] = null;
        continue;
      }
      const rect = el.getBoundingClientRect();
      const box = {
        x: Math.round(rect.x + window.scrollX),
        y: Math.round(rect.y + window.scrollY),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
      result[sel] = box;
      // Also key the box by "#id" when the element has one. Thumbnail cropping
      // looks boxes up by exact selector string, and the AI review names
      // elements the way a developer would — "#mce-EMAIL", not the generated
      // "form > div > input" the deterministic layers produce. Without this
      // alias an AI finding about a specific, obviously picturable field
      // silently gets no thumbnail, because nothing ever measured it under
      // the name the model used.
      const id = el.id;
      // Same escaping as cssPath above — these keys are looked up by selector,
      // so an unescaped alias would simply never match.
      const idSel = id ? `#${CSS.escape(id)}` : "";
      if (idSel && !(idSel in result)) result[idSel] = box;
    } catch {
      result[sel] = null;
    }
  }
  return result;
}

// tsx's dev-mode esbuild transform (keepNames: true, not user-configurable)
// wraps named function/const declarations with calls to a module-level
// `__name` helper for stack-trace friendliness. Playwright serializes
// in-page functions via toString() and runs that source in complete
// isolation in the browser, where `__name` doesn't exist — this shims it
// locally so the extracted source is self-contained regardless of whether
// it went through that transform (a plain `tsc` production build never
// injects these calls in the first place, so this is a harmless no-op there).
// `arg`, when provided, is baked into the generated source as a JSON
// literal rather than passed via Playwright's separate evaluate() argument
// — keeps this helper's signature simple and avoids relying on Playwright's
// string-vs-function evaluate() argument-passing semantics.
function toBrowserScript<A>(fn: (arg: A) => unknown, arg?: A): string {
  const argLiteral = arg === undefined ? "" : JSON.stringify(arg);
  return `(() => { const __name = (fn) => fn; return (${fn.toString()})(${argLiteral}); })()`;
}

// Every selector a finding could plausibly reference — axe violation
// targets plus everything surfaced in domSignals and the typography blocks —
// so we can pre-resolve bounding boxes for all of them in one pass while
// the page is still open.
function collectCandidateSelectors(
  axe: AxeRunResult,
  domSignals: DomSignals,
  typographyBlocks: TypographyBlock[]
): string[] {
  const selectors = new Set<string>();

  for (const violation of axe.violations) {
    for (const node of violation.nodes) selectors.add(axeTargetToSelector(node.target));
  }
  for (const block of typographyBlocks) selectors.add(block.selector);
  for (const h of domSignals.headingTree) selectors.add(h.selector);
  for (const l of domSignals.landmarks) selectors.add(l.selector);
  for (const img of domSignals.images) selectors.add(img.selector);
  for (const el of domSignals.interactiveElements) selectors.add(el.selector);
  for (const form of domSignals.forms) {
    selectors.add(form.selector);
    for (const field of form.fields) selectors.add(field.selector);
    for (const err of form.errorMessages) selectors.add(err.selector);
  }
  for (const a of domSignals.animatedElements) selectors.add(a.selector);

  return Array.from(selectors);
}

// Screenshotting each flagged element directly, rather than cropping it out
// of one document-level full-page image, is the precise path: Playwright
// scrolls the element into view — inside inner scroll containers, fixed
// overlays, anywhere — and captures exactly that element, so the thumbnail
// is correct no matter how the page handles scrolling. The trade-off is one
// screenshot per element, so we cap the count, prioritize by severity
// (critical elements first), enforce an overall wall-clock budget, and make
// every capture best-effort — a single element that's detached, mid-animation,
// or slow to settle must never fail or stall the whole scan.
// 105 and the fifteen below, inside twelve seconds: a picture costs about 30ms
// (35 took 1.1s on moma.org, 25 December 2026), and at sixty that page left ten
// images to the slower second visit, which ran out of time.
const MAX_ELEMENT_SHOTS = 105;
const ELEMENT_SHOT_BUDGET_MS = 12_000;
// Kept clear at the end of the render budget for the unbudgeted tail: the
// dialog probe, the preference probe, and assembling the result. Without it
// the last budgeted phase can run right up to the deadline and the steps
// after it push past.
const RENDER_TAIL_MARGIN_MS = 6_000;
// How long to let images, fonts and third-party scripts finish after the
// document is ready. Generous enough for a normal page to complete, short
// enough that one unreachable tracker cannot take the scan down with it.
const SUBRESOURCE_WAIT_MS = 12_000;
// Per-channel standard deviation below which a capture is essentially one
// solid colour — an invisible element, or one caught mid-reveal.
// Per-channel standard deviation below which an image is essentially one flat
// colour. Exported so every capture path applies the same bar — a threshold
// that lives in two places drifts, and the one place that lacked this check
// shipped white rectangles.
export const BLANK_STDEV = 2.5;
const ELEMENT_IMPACT_ORDER: Record<string, number> = {
  critical: 0,
  serious: 1,
  moderate: 2,
  minor: 3,
};

// axe rules that flag an image missing its text alternative. Their captures
// feed the alt-text suggester (aiReview/suggestAltText.ts), which needs the
// real image pixels — so these get capture priority and a load-wait.
// Below this, on either side, an element cannot be identified from a picture
// of itself. Icons, checkboxes, radio buttons, close crosses.
const TINY_ELEMENT_PX = 48;

const IMAGE_ALT_RULES = new Set(["image-alt", "input-image-alt", "role-img-alt", "svg-img-alt", "area-alt"]);

/** An element's rectangle inside its picture, as fractions (0..1) of the frame. */
export type PictureBox = { x: number; y: number; width: number; height: number };
type Shot = { image: string; box?: PictureBox };
type Rect = { x: number; y: number; width: number; height: number };

function boxWithin(el: Rect, frame: Rect): PictureBox | undefined {
  if (frame.width <= 0 || frame.height <= 0) return undefined;
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const x0 = clamp((el.x - frame.x) / frame.width);
  const y0 = clamp((el.y - frame.y) / frame.height);
  const x1 = clamp((el.x + el.width - frame.x) / frame.width);
  const y1 = clamp((el.y + el.height - frame.y) / frame.height);
  if (x1 <= x0 || y1 <= y0) return undefined;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

async function captureElementScreenshots(
  page: Page,
  // Absolute time this phase must not run past, shared with the rest of the
  // render. Its own budget still applies; whichever is sooner wins.
  hardDeadline: number,
  axe: AxeRunResult,
  // Extra element-specific selectors from the deterministic non-axe layers
  // (typography, motion, components, dialogs). Those findings are evaluated
  // after the page has closed, so they can't reach this capture on their own
  // — but their selectors are known during render, and this precise capture
  // (scroll + element screenshot) is far more reliable than cropping a small
  // element out of the full-page image. Page-level selectors ("body"/"html")
  // are filtered by the caller since there's no single element to picture.
  extraSelectors: string[] = []
): Promise<Record<string, Shot>> {
  const orderedSelectors: string[] = [];
  const seen = new Set<string>();
  const imageSelectors = new Set<string>();
  const pushUnique = (selector: string) => {
    if (selector && !seen.has(selector)) {
      seen.add(selector);
      orderedSelectors.push(selector);
    }
  };
  // Image-alt violations first (their pixels are needed downstream for
  // alt-text suggestions), then everything else by severity.
  const byImpact = [...axe.violations].sort((a, b) => {
    const aImg = IMAGE_ALT_RULES.has(a.id) ? 0 : 1;
    const bImg = IMAGE_ALT_RULES.has(b.id) ? 0 : 1;
    if (aImg !== bImg) return aImg - bImg;
    return (
      (ELEMENT_IMPACT_ORDER[a.impact ?? "minor"] ?? 3) -
      (ELEMENT_IMPACT_ORDER[b.impact ?? "minor"] ?? 3)
    );
  });
  // 1. Image-alt selectors — their captures feed the alt-text suggester.
  for (const violation of byImpact) {
    if (!IMAGE_ALT_RULES.has(violation.id)) continue;
    for (const node of violation.nodes) {
      const selector = axeTargetToSelector(node.target);
      imageSelectors.add(selector);
      pushUnique(selector);
    }
  }
  // 2. Deterministic non-axe selectors (typography, motion, components,
  //    dialogs) next. There are only a handful, and each is the sole way its
  //    finding can be pictured (it's evaluated after the page closes) — so
  //    give them priority over the long tail of axe selectors rather than
  //    letting a violation-heavy page exhaust the capture budget first.
  for (const selector of extraSelectors) pushUnique(selector);
  // 3. The remaining axe selectors, by severity.
  for (const violation of byImpact) {
    for (const node of violation.nodes) pushUnique(axeTargetToSelector(node.target));
  }

  const result: Record<string, Shot> = {};
  const deadline = Math.min(Date.now() + ELEMENT_SHOT_BUDGET_MS, hardDeadline);
  // Cap generously — the deterministic selectors plus axe findings — so
  // neither group is starved by a violation-heavy page.
  for (const selector of orderedSelectors.slice(0, MAX_ELEMENT_SHOTS + 15)) {
    if (Date.now() > deadline) break;
    try {
      const locator = await locate(page, selector);
      if ((await locator.count()) === 0) continue;

      // Lazy-loaded images (loading="lazy", IntersectionObserver loaders)
      // only start fetching once scrolled into view — screenshotting right
      // away grabs an empty placeholder, which the blank-detector below then
      // discards, losing exactly the pixels the alt-text suggester needs.
      // Scroll first, then wait until the underlying <img> has actually
      // decoded real pixels (complete + naturalWidth) before shooting.
      //
      // The scroll is for every element, not only images: the check below asks
      // what is painted at the element's place, and off the screen that is
      // nothing. Without it, whatever lay below the fold was skipped here and
      // left to the soft crop or the capped second visit (on moma.org, eleven
      // images got no picture at all).
      await locator.scrollIntoViewIfNeeded({ timeout: 1_000 }).catch(() => {});
      const isImage = await locator.evaluate((el) => el instanceof HTMLImageElement).catch(() => false);
      if (isImage || imageSelectors.has(selector)) {
        await locator
          .evaluate(
            (el) =>
              new Promise<void>((resolve) => {
                const img =
                  el instanceof HTMLImageElement ? el : el.querySelector("img");
                if (!img || (img.complete && img.naturalWidth > 0)) return resolve();
                const done = () => resolve();
                img.addEventListener("load", done, { once: true });
                img.addEventListener("error", done, { once: true });
                setTimeout(done, 1_500);
              }),
            undefined,
            { timeout: 2_500 }
          )
          .catch(() => {});
      }

      const box = await locator.boundingBox();
      if (!box || box.width < 2 || box.height < 2) continue;
      // Laid out is not the same as visible. An element sitting behind a
      // full-page overlay reports a perfectly good box, and screenshotting it
      // returns the overlay's pixels — a thumbnail of the wrong thing, which
      // is worse than none in a report whose whole job is showing proof.
      //
      // Measured before adding: on a site whose real content sits in an
      // overlay above the document, 33 of 34 flagged elements were covered, so
      // nearly every thumbnail in that report pictured something else. On two
      // ordinary sites nothing was covered and nothing was lost. This also
      // protects the alt-text suggester downstream, which reads these pixels —
      // a covered <img> would otherwise get the overlay described instead.
      if (!(await isActuallyOnScreen(locator))) continue;

      // An element too small to be identified on its own is photographed with
      // its surroundings instead. Measured on bundesregierung.de: 21 of 38
      // thumbnails came back narrower than the box the report shows them in,
      // sixteen of those icons under 21px square, which the layout magnified
      // into smudges. The icon alone could not have been identified at any
      // size — what tells the reader which one is meant is the button it sits
      // in and the text beside it.
      //
      // The alt-text suggester reads these same pixels, and it gains here for
      // the same reason: seventeen pixels of glyph is not something to write a
      // description from either.
      const elBox = await locator.boundingBox().catch(() => null);
      if (elBox && (elBox.width < TINY_ELEMENT_PX || elBox.height < TINY_ELEMENT_PX)) {
        const withContext = await captureRegionAround(page, selector, 260, 120);
        if (withContext) result[selector] = withContext;
        continue;
      }
      const { raw } = await shootElement(page, locator, 2_500);
      const resized = await encodeShot(sharp(raw));

      // Some flagged elements (invisible/covered overlay buttons, empty
      // transparent hit-targets, off-screen carousel slides) screenshot as a
      // flat blank rectangle — technically a valid capture but useless and
      // confusing to show a business owner. A near-zero per-channel standard
      // deviation means the image is essentially one solid color, so drop it
      // and let the finding show without a thumbnail rather than with a
      // meaningless white box.
      //
      // Measured, not assumed: an added scroll-into-view plus a settle-and-
      // retry for blank frames (on the theory that reveal animations were
      // being caught mid-fade) changed coverage on a scroll-animated test site
      // by exactly nothing while adding ~7s per scan. These elements really
      // are blank. Don't reintroduce it without evidence.
      const stats = await sharp(resized).stats().catch(() => null);
      const maxStdev = stats ? Math.max(...stats.channels.map((c) => c.stdev)) : 1;
      if (maxStdev < BLANK_STDEV) continue;

      result[selector] = { image: resized.toString("base64") };
    } catch {
      // Detached node, timed-out scroll-into-view, invalid selector, etc.
      // — skip this one element, keep capturing the rest.
    }
  }
  return result;
}

// How tall a thing can be and still be one element rather than a region. A
// search field is tens of pixels; a section is hundreds. Height only, on
// purpose: real controls often run the full width of their column, so a width
// test would reject exactly what we want to picture.
const MAX_COMPONENT_HEIGHT_PX = 220;
// Every element the report points at gets a picture. Ten shots in twelve
// seconds left whatever came eleventh with the "not-attempted" note: seven bare
// cards on moma.org, every one of them a limit rather than a fact about the
// page. Thirty in twenty leaves room for the fallbacks below as well (focusing
// a skip link, picturing a hidden element's container), which cost a second
// look each. The visit is one navigation on the pooled browser; the budget
// bounds the worst case at eight seconds more than before.
const SECOND_PASS_BUDGET_MS = 20_000;
const MAX_SECOND_PASS_SHOTS = 30;
// A region's picture is its top: at most 0.6 of its width tall, never less
// than the floor. Enough to show where the region starts and what it holds,
// not a strip of the whole page.
const TOP_CROP_ASPECT = 0.6;
const TOP_CROP_MIN_HEIGHT_PX = 320;
// Space kept round an element photographed in place from the screen, so a
// blank or covered element arrives with what sits beside it.
const IN_PLACE_PAD_PX = 40;
// Below this, a tight crop of the element on its own is too small to read and
// too plain to survive the blank-frame check — photograph its surroundings
// instead. Above it, the element fills the frame on its own.
const REGION_CAPTURE_MAX_HEIGHT_PX = 120;

/**
 * Whether the element is the thing actually painted at its own coordinates.
 *
 * Hit-tests a few points across the element and asks what the browser says is
 * on top. A covered element still reports a perfectly good bounding box, so
 * this is the only reliable way to tell "on screen" from "laid out but hidden
 * behind an overlay" — and photographing the latter yields a picture of the
 * overlay, which is how a report ends up showing the wrong element.
 *
 * An ancestor counts as a hit: transparent or pointer-events:none elements
 * report their container, which is still the right part of the page.
 */
async function isActuallyOnScreen(locator: Locator): Promise<boolean> {
  try {
    return await locator.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) return false;
      // Several points, because a partly-covered element is still worth a
      // picture — a fully covered one is not.
      const points: Array<[number, number]> = [
        [0.5, 0.5],
        [0.15, 0.5],
        [0.85, 0.5],
      ];
      return points.some(([fx, fy]) => {
        const hit = document.elementFromPoint(rect.left + rect.width * fx, rect.top + rect.height * fy);
        if (!hit) return false;
        if (hit === el || el.contains(hit) || hit.contains(el)) return true;
        // elementFromPoint called on the document stops at a shadow host: for
        // an element inside a web component it returns the host, and
        // contains() does not cross the boundary in either direction — so
        // every visible shadow element failed this check and was refused a
        // picture as "missing". Walk the composed tree instead: if the hit is
        // among el's shadow-crossing ancestors (or vice versa), the point
        // genuinely lands on this element's slab of the page.
        // Inline loops, no named inner function — esbuild's keepNames rewrites
        // those into __name calls that do not exist in the page.
        let n: Node | null = el;
        while (n) {
          if (n === hit) return true;
          n = n.parentNode instanceof ShadowRoot ? n.parentNode.host : n.parentNode;
        }
        let m: Node | null = hit;
        while (m) {
          if (m === el) return true;
          m = m.parentNode instanceof ShadowRoot ? m.parentNode.host : m.parentNode;
        }
        return false;
      });
    });
  } catch {
    return false;
  }
}

/**
 * Walks up from a small element to the nearest ancestor that still reads as
 * one component, so the capture shows the thing in context — a field with the
 * space where its label should be, not a bare white box.
 *
 * Returns null when no ancestor qualifies, in which case the caller shoots the
 * element itself.
 */
async function contextAncestor(locator: Locator): Promise<ElementHandle<Node> | null> {
  try {
    const handle = await locator.evaluateHandle((el) => {
      let node = el as HTMLElement;
      let best: HTMLElement | null = null;
      // Walk up while the ancestor still reads as one component. Stop as soon
      // as the frame is wide enough to be legible — a thumbnail of a "…" link
      // and nothing else is technically the right element and completely
      // useless; the sentence around it is what makes the finding land.
      for (let i = 0; i < 6 && node.parentElement; i++) {
        node = node.parentElement;
        const rect = node.getBoundingClientRect();
        if (rect.height > 220 || rect.width < 8) break;
        best = node;
        if (rect.width >= 200 && rect.height >= 40) break;
      }
      return best;
    });
    return handle.asElement();
  } catch {
    return null;
  }
}

// Element-only capture: crop, downscale, and reject a frame that turned out to
// be a single flat colour (an invisible or covered element).
async function captureLocator(page: Page, locator: Locator | ElementHandle<Node>): Promise<string | null> {
  try {
    const { raw, scale } = await shootElement(page, locator, 2_500);
    // A frame this small can't show anything a reader could act on — it
    // renders as a blurry smudge next to the finding and undermines the very
    // point of showing evidence. The written element label does that job
    // better at this size.
    const rawMeta = await sharp(raw).metadata().catch(() => null);
    if (!rawMeta?.width || !rawMeta.height || rawMeta.width < 80 * scale || rawMeta.height < 20 * scale) return null;
    const resized = await encodeShot(sharp(raw));
    const stats = await sharp(resized).stats().catch(() => null);
    const maxStdev = stats ? Math.max(...stats.channels.map((c) => c.stdev)) : 1;
    if (maxStdev < BLANK_STDEV) return null;
    return resized.toString("base64");
  } catch {
    return null;
  }
}

// How long to keep waiting for a page to hold still. Generous enough for a
// slow hero to finish, short enough that a permanently animating page costs
// this much and no more.
const LAYOUT_SETTLE_TIMEOUT_MS = 3_000;
const LAYOUT_SETTLE_INTERVAL_MS = 250;

/**
 * Resolves once the page's geometry stops changing, or when the budget runs
 * out — whichever comes first. Best-effort: a page that never settles simply
 * costs the budget and gets photographed anyway.
 */
async function settleLayout(page: Page): Promise<void> {
  await page
    .evaluate(
      async ({ timeout, interval }) => {
        // Written without a named inner function on purpose. tsx's esbuild
        // transform (keepNames) rewrites named declarations into calls to a
        // module-level __name helper, which doesn't exist in the page — the
        // evaluate then throws ReferenceError, and because this whole call is
        // best-effort the failure would be swallowed and the settling would
        // silently never happen in dev. Inline callbacks are left alone.
        const deadline = Date.now() + timeout;
        let previous = "";
        let first = true;
        while (Date.now() < deadline) {
          // A cheap signature of where things are: positions and widths only,
          // enough to notice a panel sliding or resizing without reading every
          // element on a large page.
          const current = Array.from(document.querySelectorAll("body *"))
            .slice(0, 80)
            .map((el) => {
              const r = el.getBoundingClientRect();
              return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}`;
            })
            .join("|");
          if (!first && current === previous) return;
          previous = current;
          first = false;
          await new Promise((resolve) => setTimeout(resolve, interval));
        }
      },
      { timeout: LAYOUT_SETTLE_TIMEOUT_MS, interval: LAYOUT_SETTLE_INTERVAL_MS }
    )
    .catch(() => {});
}

/**
 * The top of an element, for one too tall to picture whole: a region the
 * report points at, or the visible part of the page a hidden element sits in.
 * The element is photographed as it is and then cut to its top, so the frame
 * starts where the region starts.
 */
async function captureTopOf(page: Page, target: Locator | ElementHandle<Node>): Promise<string | null> {
  try {
    const { raw, scale } = await shootElement(page, target, 4_000);
    const meta = await sharp(raw).metadata().catch(() => null);
    if (!meta?.width || !meta.height || meta.width < 80 * scale || meta.height < 20 * scale) return null;
    const height = Math.min(meta.height, Math.max(TOP_CROP_MIN_HEIGHT_PX * scale, Math.round(meta.width * TOP_CROP_ASPECT)));
    const resized = await encodeShot(sharp(raw).extract({ left: 0, top: 0, width: meta.width, height }));
    const stats = await sharp(resized).stats().catch(() => null);
    const maxStdev = stats ? Math.max(...stats.channels.map((c) => c.stdev)) : 1;
    if (maxStdev < BLANK_STDEV) return null;
    return resized.toString("base64");
  } catch {
    return null;
  }
}

/**
 * The nearest ancestor of a hidden element that is itself displayed and has
 * a size: the closed menu's bar, the folded section's heading row, the
 * slider's track. Body and html never count, since a picture of the whole
 * page points at nothing.
 */
async function visibleContainer(locator: Locator): Promise<ElementHandle<Node> | null> {
  try {
    const handle = await locator.evaluateHandle((el) => {
      // Inline loop, no named inner function (esbuild keepNames, see above).
      let node: Element | null = el;
      for (let i = 0; i < 12 && node; i++) {
        node = node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentElement;
        if (!node || node === document.body || node === document.documentElement) return null;
        const cs = getComputedStyle(node);
        if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) continue;
        const r = node.getBoundingClientRect();
        if (r.width >= 40 && r.height >= 20) return node;
      }
      return null;
    });
    return handle.asElement();
  } catch {
    return null;
  }
}

/**
 * The screen round an element, cut from the viewport rather than from the
 * element: what a visitor sees at that spot, overlay and all. For an element
 * that photographs blank on its own, or that something lies over. Returns
 * where the element sits in the frame, so the widget can outline it.
 */
async function captureInPlace(
  page: Page,
  locator: Locator
): Promise<{ image: string; box: { x: number; y: number; width: number; height: number } } | null> {
  try {
    await locator.scrollIntoViewIfNeeded({ timeout: 1_000 }).catch(() => {});
    // Viewport coordinates of the main frame, also for an element inside a
    // frame, which is what a clip of the page screenshot takes.
    const box = await locator.boundingBox();
    const view = page.viewportSize();
    if (!box || !view || box.width < 2 || box.height < 2) return null;
    const left = Math.max(0, Math.floor(box.x - IN_PLACE_PAD_PX));
    const top = Math.max(0, Math.floor(box.y - IN_PLACE_PAD_PX));
    const right = Math.min(view.width, Math.ceil(box.x + box.width + IN_PLACE_PAD_PX));
    const bottom = Math.min(view.height, Math.ceil(box.y + box.height + IN_PLACE_PAD_PX), top + 480);
    const width = right - left;
    const height = bottom - top;
    if (width < 80 || height < 20) return null;
    const { raw } = await shootRect(page, { x: left, y: top, width, height }, 2_500);
    const resized = await encodeShot(sharp(raw));
    const stats = await sharp(resized).stats().catch(() => null);
    const maxStdev = stats ? Math.max(...stats.channels.map((c) => c.stdev)) : 1;
    if (maxStdev < BLANK_STDEV) return null;
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    const x0 = clamp((box.x - left) / width);
    const y0 = clamp((box.y - top) / height);
    const x1 = clamp((box.x + box.width - left) / width);
    const y1 = clamp((box.y + box.height - top) / height);
    return { image: resized.toString("base64"), box: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } };
  } catch {
    return null;
  }
}

/**
 * The element a selector names, the main document first. Playwright's own CSS
 * engine also looks inside shadow roots, so a path measured in the page could
 * land on a web component's element that comes earlier. Only a path with no
 * match in the document itself is looked for inside components.
 */
async function locate(scope: Page | Frame, selector: string): Promise<Locator> {
  const light = scope.locator(`css:light=${selector}`);
  const inDocument = await light.count().catch(() => 0);
  return (inDocument > 0 ? light : scope.locator(selector)).first();
}

/**
 * Photographs one selector the way a reader needs to see it: scrolled into
 * view, verified as actually on screen, and framed with enough around it to
 * be legible.
 *
 * The framing is the point. A tap target flagged as too small is 30px of
 * transparent icon — shot on its own it's a smudge, which is why these used
 * to be left imageless. Shot together with its neighbours you can see both
 * the control and how little room it has, which is the finding.
 *
 * Returns null whenever there's nothing worth showing, which callers treat as
 * "no thumbnail" rather than an error.
 */
async function captureWithContext(
  scope: Page | Frame,
  selector: string
): Promise<Shot | null> {
  const locator = await locate(scope, selector);
  if ((await locator.count()) === 0) return null;
  await locator.scrollIntoViewIfNeeded({ timeout: 1_000 }).catch(() => {});

  const box = await locator.boundingBox();
  if (!box || box.width < 2 || box.height < 2) return null;
  if (!(await isActuallyOnScreen(locator))) return null;

  const target =
    box.height <= REGION_CAPTURE_MAX_HEIGHT_PX ? await contextAncestor(locator) : null;
  const image = await captureLocator("mainFrame" in scope ? scope : scope.page(), target ?? locator);
  if (!image) return null;
  if (!target) return { image };
  // The frame holds the element's surroundings, so the picture has to say
  // which part of it is meant. Both read again, after the capture's own
  // scroll into view.
  const [el, frame] = await Promise.all([locator.boundingBox(), target.boundingBox()]);
  const inFrame = el && frame ? boxWithin(el, frame) : undefined;
  return inFrame ? { image, box: inFrame } : { image };
}

/**
 * Photographs a handful of selectors on a freshly opened page.
 *
 * Exists because AI-review findings are produced after the render pass has
 * closed its page, and the model writes its own selectors — "li:nth-of-type(6)
 * > div > a > div > figure > img" — which almost never match the selector
 * strings measured during render. Those findings could therefore only ever get
 * a thumbnail by coincidence, when the model happened to name an element the
 * same way the deterministic layers did. Cropping can't fix that: with no
 * measured box there is nothing to crop.
 *
 * A second visit is the honest cost of picturing what the model actually
 * pointed at. It reuses the pooled browser, so this is one navigation rather
 * than a browser launch, and it is capped by both count and wall-clock so a
 * slow page can't stretch the scan.
 *
 * Best-effort throughout: any failure yields no thumbnail, never a failed scan.
 */
// Origin of a URL, or the string itself if it will not parse. Frame identity
// across two visits is an origin question: the path and query of a consent
// frame change per visit, the host does not.
function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
}

/**
 * What a picture taken by a fallback shows, when it is not simply the element.
 * The reader is told, so a picture of the menu bar is never taken for a
 * picture of the link folded inside it.
 */
export type PictureShows = "container" | "focused" | "top" | "covered";

export interface FreshCaptureResult {
  shots: Record<string, string>;
  /** Where the element sits in its picture, for the in-place captures. */
  boxes?: Record<string, { x: number; y: number; width: number; height: number }>;
  /** Set only for a picture a fallback took. */
  shows?: Record<string, PictureShows>;
  /**
   * Why a selector could not be photographed, where the page could tell us.
   * "hidden" and "offscreen" are usually correct behaviour rather than a
   * fault — the report just has to say so instead of showing a blank.
   */
  unpicturable: Record<
    string,
    | "hidden"
    | "offscreen"
    | "missing"
    | "too-large"
    | "no-usable-image"
    // The loop never reached it: the per-scan shot cap or the time budget ran
    // out first. Not a fact about the element at all, and the report has to
    // say so rather than leave the card bare — this was the last silent way
    // out of this function, found by counting seven bare cards on moma.org.
    | "not-attempted"
    // Locating it threw: a selector the engine accepts but the browser's
    // querySelector does not, or a node that detached mid-visit.
    | "unreachable"
  >;
}

/** Scrolls to the foot of the page a screen at a time, so that what loads on
 *  sight loads, then back to the top. At most 25 screens, about 4 seconds. */
async function walkDownPage(page: Page): Promise<void> {
  try {
    for (let i = 0; i < 25; i++) {
      const more = await page.evaluate(() => {
        window.scrollBy({ top: window.innerHeight * 0.9, behavior: "instant" });
        return window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 2;
      });
      await page.waitForTimeout(120);
      if (!more) break;
    }
    await page.waitForTimeout(1_000);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  } catch {
    // The page moved on. The captures that follow say what they could not find.
  }
}

export async function captureSelectorsFresh(
  url: string,
  selectors: string[],
  // Selectors that name a discrete element by tag or id are worth capturing at
  // any height (a tall product photo is still one photo). Everything else has
  // to prove it's component-sized, because the model is told to fall back to
  // the containing section for layout findings and a picture of a section
  // tells the reader nothing.
  alwaysCapture: (selector: string) => boolean,
  // Selectors measured inside an iframe rather than the main document, keyed
  // to the frame they came from. A consent banner is very often one of these:
  // Sourcepoint, OneTrust and Didomi all render theirs in a third-party frame.
  // Its selector is a path through that frame's document, and run against the
  // main document it does not mean nothing -- it means something else. On
  // spiegel.de the banner's path matched two unrelated elements in the host
  // page, and the first of them is what we photographed.
  frameForSelector: Record<string, string> = {}
): Promise<FreshCaptureResult> {
  if (selectors.length === 0) return { shots: {}, unpicturable: {} };

  return withPage(async (page: Page) => {
    const result: FreshCaptureResult = { shots: {}, unpicturable: {}, boxes: {}, shows: {} };
    try {
      await page.goto(url, { waitUntil: "load", timeout: 20_000 });
      // Same brief settle the main render allows for SPA content.
      await page.waitForTimeout(1_200);
      // Deliberately NOT running neutralizeScrollClippingInPage here, even
      // though the main render pass does. That helper un-clips inner scroll
      // containers so the document-level full-page screenshot can see past
      // them — necessary for cropping, actively harmful here. On a page whose
      // real scroller is an inner `overflow:auto` div, removing the overflow
      // stops that div scrolling, so scrollIntoViewIfNeeded can no longer
      // bring the element into the viewport: measured on rijksakademie.nl, the
      // newsletter field went from y=438 (a clean 673x121 capture) to y=2064
      // and a negative clip height, i.e. no picture at all. This path doesn't
      // need the helper anyway — Playwright scrolls inner containers by itself.
    } catch {
      // Couldn't get back to the page at all. No thumbnails, no harm.
      return result;
    }

    const deadline = Date.now() + SECOND_PASS_BUDGET_MS;
    let walked = false;
    for (const selector of selectors.slice(0, MAX_SECOND_PASS_SHOTS)) {
      if (Date.now() > deadline) break;
      try {
        // Match the frame by origin, not by full URL. CMP frame URLs carry a
        // per-visit message id -- spiegel.de's ends "?message_id=142" -- so an
        // exact comparison would miss on the second visit every time.
        const wantOrigin = frameForSelector[selector];
        // Main frame excluded for the same reason as the frame audit: every
        // file:// document's origin is the literal string "null", and an
        // origin match would hand a fixture's selectors to the host page.
        const scope: Page | Frame = wantOrigin
          ? (page.frames().find((f) => f !== page.mainFrame() && originOf(f.url()) === wantOrigin) ?? page)
          : page;
        // The frame is gone on this visit (consent already given, a different
        // CMP flight, a frame that failed to load). Photographing the same
        // path against the main document would produce a picture of something
        // else entirely, so take none.
        if (wantOrigin && scope === page) {
          result.unpicturable[selector] = "missing";
          continue;
        }
        // Not here yet: an embed may load only once it is scrolled to. The scan
        // met it because its keyboard walk moves down the page, and this visit
        // starts at the top. One walk down the page, for the whole visit.
        if (!walked && (await (await locate(scope, selector)).count().catch(() => 0)) === 0) {
          walked = true;
          await walkDownPage(page);
        }
        // A selector that doesn't name one discrete element has to prove it's
        // component-sized before we spend a shot on it — the model is told to
        // fall back to the containing section for layout findings, and a
        // picture of a whole section tells the reader nothing.
        if (!alwaysCapture(selector)) {
          const box = await (await locate(scope, selector)).boundingBox().catch(() => null);
          if (box && box.height > MAX_COMPONENT_HEIGHT_PX) {
            // A whole region rather than a component. A photograph of an entire
            // section does not say which part of it is at fault, but a card
            // with no picture does not say where on the page the section is
            // either, and every element pointed at gets a picture. Its top,
            // then, cut to a frame, and the reader is told it is the top of a
            // region.
            const top = await captureTopOf(page, await locate(scope, selector));
            if (top) {
              result.shots[selector] = top;
              result.shows![selector] = "top";
            } else {
              result.unpicturable[selector] = "too-large";
            }
            continue;
          }
        }
        const shot = await captureWithContext(scope, selector);
        if (shot) {
          result.shots[selector] = shot.image;
          if (shot.box) result.boxes![selector] = shot.box;
          continue;
        }
        // No picture. Find out why, because a finding with nothing to look at
        // and no explanation is one the reader cannot place — which is how a
        // hidden dialog came to be reported as an unidentifiable "Dialog".
        // Most of these are entirely correct: a skip link lives off-screen
        // until it takes focus, and a search panel has no size until it is
        // opened. Saying so turns an apparent malfunction into information.
        const why = await scope
          .evaluate(([sel]) => {
            try {
              const el = document.querySelector(sel);
              if (!el) return "missing";
              const cs = getComputedStyle(el);
              if (cs.display === "none" || cs.visibility === "hidden") return "hidden";
              if (parseFloat(cs.opacity) === 0) return "hidden";
              const r = el.getBoundingClientRect();
              if (r.width < 2 || r.height < 2) return "hidden";
              // Deliberately off to one side — the standard way a skip link is
              // kept out of sight until somebody tabs to it.
              if (r.right < 0 || r.bottom < 0 || r.left > window.innerWidth) return "offscreen";
              // Resolvable, on screen, sized — and the capture still produced
              // nothing usable. Blank frames are discarded on purpose (a flat
              // rectangle of one colour tells the reader nothing and has been
              // shipped as a "screenshot" before), and an element hidden
              // behind an overlay photographs the overlay. Either way there
              // is no picture, and saying so beats a silent blank: the last
              // card on the Guardian sat bare for exactly this reason after
              // three other causes had been explained.
              return "no-usable-image";
            } catch (e) {
              return "missing";
            }
          }, [selector] as const)
          .catch(() => "");
        // A second way to picture it, chosen by what kept the first from
        // working. Only what is gone (missing) or cannot be found
        // (unreachable) is left without one.
        const locator = await locate(scope, selector);
        if (why === "offscreen") {
          // A skip link, nearly always: off the edge until the keyboard
          // reaches it. Put the keyboard on it and it shows itself.
          await locator.focus({ timeout: 1_000 }).catch(() => {});
          await page.waitForTimeout(200);
          const focused = await captureWithContext(scope, selector);
          if (focused) {
            result.shots[selector] = focused.image;
            if (focused.box) result.boxes![selector] = focused.box;
            result.shows![selector] = "focused";
            continue;
          }
        }
        if (why === "hidden" || why === "offscreen") {
          // Folded away: picture the part of the page it is folded into.
          const container = await visibleContainer(locator);
          if (container) {
            await container.scrollIntoViewIfNeeded({ timeout: 1_000 }).catch(() => {});
            const shot = await captureTopOf(page, container);
            if (shot) {
              result.shots[selector] = shot;
              result.shows![selector] = "container";
              continue;
            }
          }
        }
        if (why === "no-usable-image") {
          // Blank on its own, or something lies over it: the screen at that
          // spot, with the element outlined where it is.
          const covered = !(await isActuallyOnScreen(locator));
          const inPlace = await captureInPlace(page, locator);
          if (inPlace) {
            result.shots[selector] = inPlace.image;
            result.boxes![selector] = inPlace.box;
            if (covered) result.shows![selector] = "covered";
            continue;
          }
        }
        if (why) result.unpicturable[selector] = why as FreshCaptureResult["unpicturable"][string];
      } catch {
        // Invalid selector, detached node, timeout. Skip it and keep going —
        // but on the record: an exception here used to leave the finding with
        // no picture and no reason, indistinguishable from never having been
        // tried.
        result.unpicturable[selector] = "unreachable";
      }
    }
    // Whatever the loop never reached — past the shot cap, or past the
    // deadline — gets the honest reason rather than silence.
    for (const selector of selectors) {
      if (!(selector in result.shots) && !(selector in result.unpicturable)) {
        result.unpicturable[selector] = "not-attempted";
      }
    }
    return result;
  }).catch(() => ({ shots: {}, unpicturable: {} }));
}

// Dark-pattern signals, gathered from every frame rather than just the main
// document. This matters more here than for any other layer: the single most
// common dark pattern is a consent banner, and the major consent-management
// platforms (Sourcepoint, TrustArc, Quantcast, …) render theirs inside an
// iframe, where page.evaluate never sees it. Playwright drives the browser
// directly, so it can evaluate inside cross-origin frames too.
//
// The main frame wins for the consent banner (a CMP iframe usually holds the
// only one, but if both have a candidate the top-level page is the honest
// one to report). Per-pattern caps are re-applied after merging so a page of
// many frames can't flood the report. Wholly best-effort: any frame that is
// detached, blocked, or slow is skipped rather than failing the scan.
const MAX_FRAMES_SCANNED = 12;

async function collectDarkPatternsAcrossFrames(page: Page): Promise<DarkPatternSignals> {
  const merged: DarkPatternSignals = {
    consentBanner: null,
    consentA11y: null,
    confirmshaming: [],
    preCheckedOptIns: [],
    urgencyClaims: [],
  };
  const frames = page.frames().slice(0, MAX_FRAMES_SCANNED);
  for (const frame of frames) {
    try {
      const signals = await frame.evaluate<DarkPatternSignals>(
        toBrowserScript(collectDarkPatternSignalsInPage)
      );
      if (!merged.consentBanner && signals.consentBanner) {
        merged.consentBanner = signals.consentBanner;
        // The screen-reader facts travel with the banner they were measured
        // beside — a later frame's banner must not pair with an earlier
        // frame's measurements.
        merged.consentA11y = signals.consentA11y;
        // Remember where it was found. Its selector is a path through this
        // frame's document, and the capture pass runs against the host page
        // unless it is told otherwise.
        if (frame !== page.mainFrame()) {
          merged.consentBanner.frameUrl = frame.url();
        }
      }
      merged.confirmshaming.push(...signals.confirmshaming);
      merged.preCheckedOptIns.push(...signals.preCheckedOptIns);
      merged.urgencyClaims.push(...signals.urgencyClaims);
    } catch {
      // Detached frame, navigation mid-evaluate, or a context we can't reach.
    }
  }
  merged.confirmshaming = merged.confirmshaming.slice(0, 6);
  merged.preCheckedOptIns = merged.preCheckedOptIns.slice(0, 8);
  merged.urgencyClaims = merged.urgencyClaims.slice(0, 6);
  return merged;
}

// Captures a padded region of the viewport around an element, rather than the
// element's own box. Used by the text-resize passes, where the element being
// flagged is one whose text has been pushed out of its own bounds — so the box
// alone is empty and the evidence lives in what surrounds it.
//
// Returns null rather than a blank image: a white rectangle presented as proof
// of a problem is worse than no picture, the same rule the desktop and mobile
// capture paths follow.
const REGION_PADDING_PX = 48;

async function captureRegionAround(
  page: Page,
  selector: string,
  // Smallest frame worth returning. An icon is 16-20px square and a fixed
  // 48px of padding still yields something no reader can identify, so callers
  // picturing small controls ask for a frame that holds enough around it to
  // say which control is meant.
  minWidth = 0,
  minHeight = 0
): Promise<Shot | null> {
  try {
    const locator = await locate(page, selector);
    if ((await locator.count()) === 0) return null;
    await locator.scrollIntoViewIfNeeded({ timeout: 1_000 }).catch(() => {});

    const box = await locator.boundingBox();
    if (!box) return null;

    const viewport = page.viewportSize();
    if (!viewport) return null;

    // Clamp to the viewport: boundingBox is viewport-relative after the
    // scroll, and a clip outside those bounds fails.
    const padX = Math.max(REGION_PADDING_PX, (minWidth - box.width) / 2);
    const padY = Math.max(REGION_PADDING_PX, (minHeight - box.height) / 2);
    const left = Math.max(0, Math.floor(box.x - padX));
    const top = Math.max(0, Math.floor(box.y - padY));
    const right = Math.min(viewport.width, Math.ceil(box.x + box.width + padX));
    const bottom = Math.min(viewport.height, Math.ceil(box.y + box.height + padY));
    const width = right - left;
    const height = bottom - top;
    if (width < 8 || height < 8) return null;

    const { raw } = await shootRect(page, { x: left, y: top, width, height }, 3_000);
    const resized = await encodeShot(sharp(raw));

    const stats = await sharp(resized).stats().catch(() => null);
    const maxStdev = stats ? Math.max(...stats.channels.map((c) => c.stdev)) : 1;
    if (maxStdev < BLANK_STDEV) return null;

    const inFrame = boxWithin(box, { x: left, y: top, width, height });
    return { image: resized.toString("base64"), ...(inFrame ? { box: inFrame } : {}) };
  } catch {
    return null;
  }
}

// WCAG 1.4.4 (Resize Text) and 1.4.12 (Text Spacing) are both defined by what
// happens when the reader changes something, so neither can be judged from
// static markup — the only honest test is to apply the change and measure.
// Runs after the screenshots and the keyboard walk (both would be disturbed by
// restyling the page) and before the mobile pass, while still at desktop width.
// Best-effort throughout: a failure here costs these findings, nothing else.
async function collectTextResizeSignals(page: Page): Promise<TextResizeSignals> {
  const empty: ClipMeasurement = {
    clipped: [],
    snippets: {},
    documentScrollWidth: 0,
    viewportWidth: 0,
  };
  let resizeFailed = false;
  // A measurement that threw is an empty one, and an empty one reads as
  // "nothing was cut off", so it is also a check that did not finish.
  const measure = () =>
    page.evaluate<ClipMeasurement>(toBrowserScript(measureTextClippingInPage)).catch(() => {
      resizeFailed = true;
      return empty;
    });

  // Baseline first: anything already clipping its own content is a
  // pre-existing layout bug, not something the resize broke.
  const baseline = await measure();

  const baselineClipped = new Set(baseline.clipped);

  const withCss = async (css: string, captureViewport: boolean): Promise<ClipMeasurement> => {
    try {
      const handle = await page.addStyleTag({ content: css });
      // Let the restyle settle before measuring — reflow is not synchronous
      // with the style tag being appended.
      await page.waitForTimeout(200);
      const result = await measure();

      // Capture the evidence NOW, while the page is still broken. Once the
      // override comes off, the clipping is gone and any later screenshot
      // would show a perfectly healthy element, contradicting the finding.
      // Only the one element the finding will actually name is shot — the
      // report shows a single thumbnail, so capturing more is pure cost.
      const firstBroken = result.clipped.find((sel) => !baselineClipped.has(sel));
      if (firstBroken) {
        // Photograph a padded region around the element, not the element box.
        //
        // The box is exactly the wrong thing to capture here: the override has
        // pushed the text outside it, so an element-only screenshot returns a
        // blank white rectangle. That was shipping as "evidence" of clipping
        // and showed nothing at all. The region around it is what makes the
        // truncation legible.
        const shot = await captureRegionAround(page, firstBroken);
        if (shot) result.shots = { [firstBroken]: shot.image };
      }

      // Sideways scrolling belongs to the page, not to any element, so the
      // viewport itself is the only thing that can show it.
      if (captureViewport && result.documentScrollWidth > result.viewportWidth + 5) {
        const viewportShot = await shootView(page)
          .then((buf) => (buf ? encodeShot(sharp(buf)) : null))
          .catch(() => null);
        if (viewportShot) {
          const vStats = await sharp(viewportShot).stats().catch(() => null);
          const vMax = vStats ? Math.max(...vStats.channels.map((c) => c.stdev)) : 1;
          if (vMax >= BLANK_STDEV) result.viewportShot = viewportShot.toString("base64");
        }
      }

      await handle.evaluate((el) => (el as Element).remove()).catch(() => {});
      await page.waitForTimeout(80);
      return result;
    } catch {
      resizeFailed = true;
      return empty;
    }
  };

  const spacing = await withCss(TEXT_SPACING_CSS, false);
  const zoom = await withCss(TEXT_ZOOM_CSS, true);

  return { baseline, spacing, zoom, failed: resizeFailed };
}

// Captures thumbnails for mobile-only findings while the page is at phone
// width. Mobile findings (tiny tap targets, breakout elements) are about
// elements as they render on a narrow screen — a hamburger toggle hidden on
// desktop, a menu that only appears in the mobile layout — so a desktop
// capture of the same selector is blank or shows the wrong thing. This runs
// during the mobile pass so each element is shot in the layout the finding is
// actually describing. Element-level (not cropped from a full-page image)
// because the mobile layout's scroll architecture is unknown here too.
const MAX_MOBILE_SHOTS = 20;
const MOBILE_SHOT_BUDGET_MS = 4_000;

async function captureMobileElementScreenshots(
  page: Page,
  hardDeadline: number,
  selectors: string[]
): Promise<Record<string, Shot>> {
  const result: Record<string, Shot> = {};
  const seen = new Set<string>();
  const deadline = Math.min(Date.now() + MOBILE_SHOT_BUDGET_MS, hardDeadline);
  for (const selector of selectors) {
    if (result[selector] || seen.has(selector)) continue;
    seen.add(selector);
    if (Object.keys(result).length >= MAX_MOBILE_SHOTS || Date.now() > deadline) break;
    try {
      const shot = await captureWithContext(page, selector);
      if (shot) result[selector] = shot;
    } catch {
      // skip this element, keep going
    }
  }
  return result;
}

// Walks the page with real Tab key presses — the check most automated
// scanners skip because it needs interaction, not static analysis. At each
// stop we record the focused element's indicator styles (outline,
// box-shadow, background, border), and once focus moves on we re-read the
// same element unfocused, so the evaluator can tell whether focusing it
// produced any visible change at all. Runs LAST in the scan: pressing Tab
// scrolls the page and mutates :focus styles, which would disturb the
// screenshots and style measurements taken earlier.
//
// The cap was 25, and a real page has far more tab stops than that: a
// header, a navigation, a cookie banner. The walk hit the cap on nearly
// every site, which the report called "Did not finish" and conformance
// read as five criteria not measured, for a walk that had worked. A press
// costs 7-10ms here, so 400 stops is about 3-4s of the 6s budget. Measured
// 17 Oct: bundesregierung.de wrapped round in 1.2s and showed two findings
// the first 25 stops could not; spiegel.de ran past 150. A page with more
// stops than this is still reported as cut short, and the budget below is
// the other backstop.
const MAX_TAB_STOPS = 400;
const KEYBOARD_BUDGET_MS = 6_000;

async function captureKeyboardNavigation(
  page: Page,
  hardDeadline: number,
  dialogSelectors: string[]
): Promise<KeyboardNavResult> {
  const stops: TabStop[] = [];
  let reachedEnd = false;
  let failed = false;
  let truncated = false;
  let nothingToFocus = false;

  // Through toBrowserScript: the reader has a named inner helper, and under
  // `npm run dev` that helper threw "__name is not defined", so every scan
  // from the dev server lost the whole keyboard walk.
  const activeStop = () => {
      // document.activeElement stops at a shadow host: focus anywhere inside a
      // web component reports the host itself. Every Tab press then returns the
      // same element and the walk concludes focus is stuck.
      //
      // Measured on this project's own widget, which renders into a shadow
      // root: the scan reported a critical keyboard trap and "1 of 1 stops
      // show no focus outline", for a component that traps nothing and draws
      // a ring on every control. Any site built from web components would have
      // received the same two findings, both false, and a critical one at
      // that. Descending into the shadow root reads what is really focused.
      let el: Element | null = document.activeElement;
      while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
      if (!el || el === document.body || el === document.documentElement) return null;
      // A path into a shadow root can match one unrelated element of the main
      // document, so "one match" is not enough: the match has to be this one.
      const namesOnly = (path: string, want: Element) => {
        const found = document.querySelectorAll(path);
        return found.length === 1 && found[0] === want;
      };
      const parts: string[] = [];
      let node: Element | null = el;
      while (node && node.nodeType === 1 && (parts.length < 6 || !namesOnly(parts.join(" > "), el))) {
        let sel = node.tagName.toLowerCase();
        if (node.id && namesOnly(`#${CSS.escape(node.id)}`, node)) {
          // Escaped for the same reason as cssPath: readUnfocused looks the
          // element up again by this selector, and an invalid one throws, so
          // the stop was recorded with unfocused: null and quietly dropped
          // from every focus-indicator check.
          parts.unshift(`#${CSS.escape(node.id)}`);
          break;
        }
        // parentElement is null for a node sitting directly in a shadow root:
        // its parent is the ShadowRoot, which is a DocumentFragment. Without
        // this the three buttons in a component all produced the bare string
        // "button", three identical stops in a row, and the trap rule fires on
        // exactly that. Counting siblings through parentNode keeps them apart,
        // and stepping to the host keeps the path going instead of stopping at
        // the boundary.
        const parent: ParentNode | null = node.parentElement ?? node.parentNode;
        if (parent && "children" in parent) {
          const tag = node.tagName;
          const siblings = Array.from(parent.children).filter((c) => c.tagName === tag);
          if (siblings.length > 1) sel += `:nth-of-type(${siblings.indexOf(node) + 1})`;
        }
        parts.unshift(sel);
        const root = node.parentNode as ShadowRoot | null;
        node = node.parentElement ?? (root && "host" in root ? (root.host as Element) : null);
      }
      const cs = getComputedStyle(el);
      // The colour the focus ring is actually seen against. An outline is
      // drawn outside the element's border box, so it sits on whatever is
      // behind the element, not on the element's own background — and that is
      // what 1.4.11 means by "adjacent background". Walk up for the first
      // ancestor with a non-transparent background, defaulting to white.
      let backdropColor = "rgb(255, 255, 255)";
      let bgNode: Element | null = el.parentElement;
      while (bgNode) {
        const bg = getComputedStyle(bgNode).backgroundColor;
        if (bg && bg !== "transparent" && !/rgba\(\s*0,\s*0,\s*0,\s*0\s*\)/.test(bg)) {
          backdropColor = bg;
          break;
        }
        bgNode = bgNode.parentElement;
      }
      // 2.4.11 Focus Not Obscured, measured at the only honest moment: while
      // the element actually holds focus, with the page scrolled wherever
      // the browser scrolled it. The walk used to visit every stop and read
      // seven style properties without ever asking whether the stop was
      // visible. Entirely-hidden is the AA bar, so the threshold is full
      // coverage, confirmed by elementFromPoint so a pinned bar sitting
      // BELOW the element in the stacking order does not count.
      let obscured: { coveredBy: string } | null = null;
      try {
        // Read from what is on top at the stop's own centre, at this scroll
        // position. The pinned elements used to be listed once, at the first
        // stop, so a header that turns fixed further down was never in the
        // list and focus hidden under it went unreported.
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          let top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
          while (top?.shadowRoot) {
            const deeper = top.shadowRoot.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
            if (!deeper || deeper === top) break;
            top = deeper;
          }
          const up = (n: Element): Element | null => n.parentElement ?? ((n.getRootNode() as ShadowRoot).host ?? null);
          const holds = (outer: Element, inner: Element | null) => {
            for (let n = inner; n; n = up(n)) if (n === outer) return true;
            return false;
          };
          for (let pin = top; pin && !holds(pin, el) && !holds(el, pin); pin = up(pin)) {
            const pos = getComputedStyle(pin).position;
            if (pos !== "fixed" && pos !== "sticky") continue;
            const pr = pin.getBoundingClientRect();
            const ix = Math.max(0, Math.min(rect.right, pr.right) - Math.max(rect.left, pr.left));
            const iy = Math.max(0, Math.min(rect.bottom, pr.bottom) - Math.max(rect.top, pr.top));
            if (ix * iy >= rect.width * rect.height * 0.995) {
              let pinSel = pin.tagName.toLowerCase();
              if (pin.id) pinSel = "#" + CSS.escape(pin.id);
              else if (pin.className && typeof pin.className === "string" && pin.className.trim()) {
                pinSel += "." + pin.className.trim().split(/\s+/)[0];
              }
              obscured = { coveredBy: pinSel };
              break;
            }
          }
        }
      } catch {
        // Geometry is extra evidence; a failure here must not cost the stop.
      }
      return {
        selector: parts.join(" > "),
        tag: el.tagName.toLowerCase(),
        obscured,
        styles: {
          outlineStyle: cs.outlineStyle,
          outlineWidth: cs.outlineWidth,
          outlineColor: cs.outlineColor,
          boxShadow: cs.boxShadow,
          backgroundColor: cs.backgroundColor,
          borderColor: cs.borderColor,
          backdropColor,
        },
      };
    };
  const readActive = () =>
    page.evaluate(toBrowserScript(activeStop)) as Promise<ReturnType<typeof activeStop>>;

  const readUnfocused = (selector: string) =>
    page.evaluate((sel: string) => {
      try {
        const el = document.querySelector(sel);
        if (!el || el === document.activeElement) return null;
        const cs = getComputedStyle(el);
        return {
          outlineStyle: cs.outlineStyle,
          outlineWidth: cs.outlineWidth,
          outlineColor: cs.outlineColor,
          boxShadow: cs.boxShadow,
          backgroundColor: cs.backgroundColor,
          borderColor: cs.borderColor,
          // Only read while focused: the unfocused state never draws a ring,
          // so its backdrop is not needed and is left at the same default.
          backdropColor: "rgb(255, 255, 255)",
        };
      } catch {
        return null;
      }
    }, selector);

  try {
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur?.();
      window.scrollTo(0, 0);
    });

    // A page of plain text has nothing for Tab to reach. Pressing it 400
    // times took 3-4s and ended as "did not finish", on 82 of the 147 US
    // federal test pages. Frames count: the focus may be inside one.
    nothingToFocus = await page.evaluate(() => {
      const wanted =
        "a[href], area[href], button, input, select, textarea, summary, iframe, frame, object, embed, audio, video, [tabindex], [contenteditable]";
      const roots: Array<Document | ShadowRoot> = [document];
      for (let i = 0; i < roots.length; i++) {
        if (roots[i].querySelector(wanted)) return false;
        for (const e of Array.from(roots[i].querySelectorAll("*"))) {
          if (e.shadowRoot) roots.push(e.shadowRoot);
          // A closed root hides what it holds, so a component is not "nothing".
          else if (e.tagName.includes("-")) return false;
        }
      }
      return true;
    });

    const deadline = Math.min(Date.now() + KEYBOARD_BUDGET_MS, hardDeadline);
    let pending: { selector: string; tag: string; styles: FocusStyles; obscured: { coveredBy: string } | null } | null = null;

    for (let i = 0; i < MAX_TAB_STOPS && !nothingToFocus; i++) {
      if (Date.now() > deadline) {
        // Out of time rather than out of page. Only counts as truncation if
        // the cycle had not already wrapped round to the start.
        truncated = !reachedEnd;
        break;
      }
      await page.keyboard.press("Tab");
      // A press is quicker than a frame, and a header that pins itself on
      // scroll does it in the next one. Read before that, the stop looked
      // clear of a bar that covers it. Only a press that scrolled waits.
      await page.evaluate(() => {
        const w = window as unknown as { __a11yScrollY?: number };
        if (w.__a11yScrollY === window.scrollY) return undefined;
        w.__a11yScrollY = window.scrollY;
        return new Promise<void>((done) => {
          setTimeout(done, 400); // a page that draws no frames; 80 ms was too short on a busy machine
          requestAnimationFrame(() => requestAnimationFrame(() => done()));
        });
      });
      const active = await readActive();

      // Focus moved on (or left the page) — now the previous element can be
      // measured in its unfocused state.
      if (pending && (!active || active.selector !== pending.selector)) {
        stops.push({
          selector: pending.selector,
          tag: pending.tag,
          focused: pending.styles,
          unfocused: await readUnfocused(pending.selector),
          obscured: pending.obscured,
        });
        pending = null;
      }

      if (!active) {
        // Focus is on <body>. What that means depends entirely on whether the
        // walk has started.
        //
        // After a stop has been recorded it means the cycle wrapped round, and
        // the walk is done. Before that it means the press went nowhere, and
        // treating it as a completed cycle ends the walk having seen nothing.
        //
        // Which is what happened on any page whose consent dialog takes focus
        // at load — a great many of them. Measured on theguardian.com: focus
        // starts inside the Sourcepoint iframe, the blur that begins the walk
        // moves it to <body>, and the first Tab press is absorbed getting back
        // into the document. The second press lands on a link and everything
        // afterwards works normally. The walk was giving up one press early
        // and reporting a page with 391 focusable elements as having none.
        //
        // Pressing on costs at most the loop's own cap, and a page that
        // genuinely has nothing to focus simply exhausts it.
        //
        // Verified against theguardian.com rather than a fixture, and that is
        // not laziness. A local fixture with an iframe that takes focus does
        // not reproduce it: blurring in the main document is enough there, and
        // the first Tab lands on a link. The absorbed press needs a
        // cross-origin subframe holding focus, which a file:// page cannot
        // have. A fixture was written, found to pass with the fix removed, and
        // deleted — a test that cannot fail is worse than none.
        if (stops.length === 0 && !pending) continue;
        reachedEnd = true;
        break;
      }

      if (pending && active.selector === pending.selector) {
        // Focus did not move — record the repeat so the evaluator can
        // detect a trap (unfocused styles are unknowable while stuck).
        stops.push({ selector: active.selector, tag: active.tag, focused: active.styles, unfocused: null, obscured: active.obscured });
      } else {
        pending = active;
      }
    }

    if (pending) {
      stops.push({ selector: pending.selector, tag: pending.tag, focused: pending.styles, unfocused: null, obscured: pending.obscured });
    }
  } catch (err) {
    logger.warn({ err }, "Keyboard walk-through failed. Reporting without keyboard findings");
    failed = true;
  }

  // A walk that recorded nothing did not succeed, whatever reachedEnd says.
  //
  // The first Tab press landing on <body> is read as the cycle having wrapped
  // round, which is right on a page with one focusable element and wrong on a
  // page whose focus is somewhere the main document cannot see. Measured on
  // theguardian.com, whose consent iframe holds focus at load: zero stops,
  // reachedEnd true, walk over in five milliseconds — and every focus check
  // downstream then found nothing to complain about and said so. A silent
  // pass on a page nobody tested is the failure mode `failed` exists to
  // prevent, so an empty walk counts as one.
  if (stops.length === 0 && !nothingToFocus) failed = true;

  // The cap is a truncation too. Exiting at MAX_TAB_STOPS without wrapping
  // means the verdicts describe the first stops of a longer page — the
  // header, the nav, the cookie banner — and the reader must be told, the
  // same as when the time budget cuts the walk short.
  if (!reachedEnd && !failed && stops.length >= MAX_TAB_STOPS - 1) truncated = true;

  // The tab sequence was recorded and, until now, never compared to
  // anything. Positive tabindex — the textbook 2.4.3 failure — and pairs of
  // consecutive stops whose focus order contradicts document order are both
  // decidable from the selectors already in hand, one evaluate after the
  // walk. Best-effort: the walk's own verdicts stand whether or not this
  // extra reading succeeds.
  let orderAnomalies: KeyboardNavResult["orderAnomalies"];
  if (!failed && stops.length > 1) {
    try {
      orderAnomalies = await page.evaluate((sels: string[]) => {
        const els = sels.map((sel) => {
          try {
            return document.querySelector(sel);
          } catch {
            return null;
          }
        });
        const positiveTabindex: Array<{ selector: string; tabindex: number }> = [];
        els.forEach((el, i) => {
          if (!el) return;
          const t = parseInt(el.getAttribute("tabindex") ?? "", 10);
          if (Number.isFinite(t) && t >= 1) positiveTabindex.push({ selector: sels[i], tabindex: t });
        });
        const domInversions: Array<{ earlierStop: string; laterStop: string }> = [];
        for (let i = 0; i + 1 < els.length; i++) {
          const a = els[i];
          const b = els[i + 1];
          if (!a || !b || a === b) continue;
          // compareDocumentPosition across shadow roots reports disconnected;
          // only same-root pairs are judged.
          if (a.getRootNode() !== b.getRootNode()) continue;
          if (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING) {
            domInversions.push({ earlierStop: sels[i], laterStop: sels[i + 1] });
          }
        }
        return { positiveTabindex, domInversions };
      }, stops.map((st) => st.selector));
    } catch (err) {
      logger.warn({ err }, "Tab-order comparison failed. Walk verdicts stand without it");
    }
  }

  // Which stops sit in a dialog or an editor, read now, while the dialog the
  // walk may have gone round is still open.
  const stopContext = await page
    .evaluate<StopContext>(
      toBrowserScript(collectStopContextInPage, {
        stops: [...new Set(stops.map((st) => st.selector))],
        dialogs: dialogSelectors,
      })
    )
    .catch(() => undefined);

  const mouseOnly = await collectMouseOnlyControls(page);
  return {
    stops,
    stopContext,
    orderAnomalies,
    reachedEnd,
    failed,
    truncated,
    mouseOnly: mouseOnly ?? [],
    mouseOnlyFailed: mouseOnly === null,
  };
}

/**
 * Reads back the elements the click-listener probe recorded (see
 * CLICK_LISTENER_PROBE in browserPool.ts) and keeps only those a keyboard
 * genuinely cannot reach.
 *
 * Every filter below removes a pattern that is correct but looks suspicious,
 * and each was put here because it fired on a real page:
 *
 *   - the handler is on <html>/<body>: event delegation, the standard way a
 *     framework routes clicks for the whole page
 *   - the element is focusable, or sits inside something focusable: the
 *     keyboard reaches it by tabbing to that
 *   - it contains a focusable element: a wrapper listening for clicks on the
 *     real control inside it
 *   - pointer-events: none, or hidden: not clickable either, so not a case of
 *     mouse-only access
 *   - larger than half the viewport: a backdrop or page shell, where the click
 *     handler is a dismiss shortcut rather than the only way to do something
 *   - an inline onclick that only goes to an address a reachable link on the
 *     page also goes to: a mouse shortcut on a card, not a locked-out control
 *   - a video or its box, where the player has a Play button Tab reaches
 *
 * Verified against qa-layers.html, which holds both faults and the five
 * correct patterns beside them: both faults reported, all five rejected, and
 * removing any single filter above makes that test fail.
 *
 * On real sites it is quiet, which is the point. gov.uk, smashingmagazine.com,
 * rijksakademie.nl and kunsthallebern.ch reported nothing at all — their
 * candidates were a delegation root, a pointer-events:none overlay and a
 * hidden sidebar. moma.org reported one, and it is real: a carousel's
 * pagination bullets, clickable, with no role and no tabindex, so the slide
 * controls cannot be reached by keyboard at all.
 */
async function collectMouseOnlyControls(page: Page): Promise<MouseOnlyControl[] | null> {
  try {
    return (await page.evaluate(String.raw`(() => {
      const __name = (fn) => fn;
      // Split in two, because "reachable" and "usable" are different claims.
      // NATIVE elements get keyboard activation from the browser. A bare
      // [tabindex] gets focus and nothing else. Enter runs no click handler
      // on a div. So it only counts as keyboard-usable when a key handler
      // exists on it or an ancestor. The old single list said [tabindex],
      // which classified <div tabindex="0" onclick> as fine (the commonest
      // 2.1.1 failure on the modern web) and tabindex="-1" as fine (which
      // the keyboard cannot reach at all).
      const NATIVE = 'a[href],button,input:not([type="hidden"]),select,textarea,summary,details,[contenteditable=""],[contenteditable="true"]';
      const TABBABLE = '[tabindex]:not([tabindex="-1"])';
      const keyTargets = window.__a11yKeyTargets;
      const hasKeyEvidence = (node) => {
        // Walks to body: delegation bound on a container or on body counts.
        // Handlers on document/window do not. They are almost always an
        // Escape handler for a dialog, not activation for this control, and
        // counting them would put the probe back to sleep on every site
        // that has a modal.
        //
        // Three binding styles, because the re-audit found the first version
        // seeing only addEventListener: an inline onkeydown= attribute and a
        // node.onkeydown = fn assignment are keyboard handling too, and a
        // correctly built control using either was carded as mouse-only.
        for (let n = node; n; n = n.parentElement) {
          if (keyTargets && keyTargets.has(n)) return true;
          if (n.hasAttribute && (n.hasAttribute("onkeydown") || n.hasAttribute("onkeyup") || n.hasAttribute("onkeypress"))) return true;
          if (typeof n.onkeydown === "function" || typeof n.onkeyup === "function" || typeof n.onkeypress === "function") return true;
        }
        return false;
      };
      const keyboardUsable = (node) => {
        if (node.matches(NATIVE)) return true;
        if (node.matches(TABBABLE)) return hasKeyEvidence(node);
        return false;
      };
      const MAX_REPORTED = 8;
      // The init script's list, joined with every element carrying an
      // inline onclick attribute. The script sees addEventListener and
      // nothing else, and a <div onclick> with no tabindex — the plainest
      // mouse-only control there is — was invisible to it. Measured on a
      // ground-truth page: planted, missed. A Set keeps an element that
      // appears in both from being carded twice.
      const tracked = Array.from(new Set([
        ...(Array.isArray(window.__a11yClickTargets) ? window.__a11yClickTargets : []),
        ...document.querySelectorAll("[onclick]"),
      ]));
      if (tracked.length === 0) return [];

      // A click that only repeats a link. A card whose picture and title
      // carry onclick="location.href='/x'" beside a real <a href="/x"> is
      // a mouse shortcut to a place the keyboard already reaches, not a
      // control the keyboard is locked out of. Measured on a11yproject.com
      // (18 December 2026): five such shortcuts were carded as critical
      // and took the page to 22 with nothing unreachable on it. The
      // exemption is narrow on purpose: the whole inline handler must be
      // one navigation to a literal address, a link the Tab key stops on
      // must go to that same address, and the element must have no
      // addEventListener click of its own, whose effect cannot be read.
      const listenerTargets = new Set(Array.isArray(window.__a11yClickTargets) ? window.__a11yClickTargets : []);
      const NAV_ASSIGN = /^\s*(?:return\s+)?(?:(?:window|document|self|top)\.)?location(?:\.href)?\s*=\s*(['"])([^'"]+)\1\s*;?\s*$/;
      const NAV_CALL = /^\s*(?:(?:window|document|self|top)\.)?location\.(?:assign|replace)\(\s*(['"])([^'"]+)\1\s*\)\s*;?\s*$/;
      const absolute = (address) => {
        try { return new URL(address, document.baseURI).href; } catch (e) { return null; }
      };
      let reachableLinks = null;
      const repeatsALink = (el) => {
        if (listenerTargets.has(el)) return false;
        const code = el.getAttribute("onclick");
        if (!code) return false;
        const m = NAV_ASSIGN.exec(code) || NAV_CALL.exec(code);
        if (!m) return false;
        const target = absolute(m[2]);
        if (!target) return false;
        if (!reachableLinks) {
          reachableLinks = new Set();
          for (const link of document.querySelectorAll("a[href]")) {
            if (link.tabIndex < 0 || link.closest("[inert]")) continue;
            if (link.getClientRects().length === 0) continue;
            if (getComputedStyle(link).visibility === "hidden") continue;
            reachableLinks.add(link.href);
          }
        }
        return reachableLinks.has(target);
      };

      // A click on the picture of a video plays or pauses it, which is what
      // the player's own Play button does. Measured on the US federal sample
      // pages (25 December 2026): Able Player, a player built for keyboard and
      // screen reader users, was carded as critical on all eleven of its
      // pages, five of them pages that pass. The click is a shortcut where
      // the browser draws the controls, where a button near it says play, or
      // where any button sits right beside the picture: an icon with no name
      // is a fault of its own and not this one.
      const PLAY = /play|pause|abspiel|wiedergabe|lecture|\blire\b|reproduc|riproduc|afspelen|odtw|spela/i;
      const repeatsPlay = (el) => {
        const media = el.matches("video, audio") ? el : el.querySelector("video, audio");
        if (!media) return false;
        if (media.controls) return true;
        let box = el.parentElement;
        for (let i = 0; box && box !== document.body; box = box.parentElement, i++) {
          // Past the player: this box holds a second one, with its own button.
          if (i >= 3 && box.querySelectorAll("video, audio").length > 1) break;
          for (const b of box.querySelectorAll('button, [role="button"], input[type="button"]')) {
            if (!keyboardUsable(b) || b.disabled || b.closest("[inert]") || b.getClientRects().length === 0) continue;
            const says = [b.getAttribute("aria-label"), b.getAttribute("title"), b.getAttribute("class"), b.value, b.textContent].join(" ");
            if (i < 3 || PLAY.test(says)) return true;
          }
        }
        return false;
      };

      // An element in a web component's shadow root is named through the
      // component: its path goes on from the shadow root to the host, and
      // Playwright's child combinator follows it back in. Measured on
      // bundesregierung.de (23 December 2026): five pictures in an embedded
      // social wall were all named "div > div > div > div > div > img", which
      // matched one unrelated photograph in the page itself, and all five
      // findings showed that photograph.
      const namesOnly = (path, want) => {
        const found = document.querySelectorAll(path);
        return found.length === 1 && found[0] === want;
      };
      const cssPath = (el) => {
        if (el.id && namesOnly("#" + CSS.escape(el.id), el)) return "#" + CSS.escape(el.id);
        const parts = [];
        let node = el;
        while (node && node.nodeType === 1 && (parts.length < 6 || !namesOnly(parts.join(" > "), el))) {
          let selector = node.tagName.toLowerCase();
          const parent = node.parentNode;
          if (parent && parent.children) {
            const siblings = Array.from(parent.children).filter((c) => c.tagName === node.tagName);
            if (siblings.length > 1) selector += ":nth-of-type(" + (siblings.indexOf(node) + 1) + ")";
          }
          parts.unshift(selector);
          node = node.parentElement || (parent && parent.host) || null;
        }
        return parts.join(" > ");
      };

      // Unlike the other snippet builders here, this one keeps the class
      // attribute (truncated). These elements are the ones with no text, no
      // href and no accessible name. That is what makes them findings. So // stripping class leaves literally "<div></div>", which tells the
      // developer nothing about which div is meant. Measured on moma.org,
      // where the offender is a carousel's pagination bullets and the class
      // "custom-swiper-pagination-clickable" is the entire identification.
      const snippetOf = (el) => {
        try {
          const clone = el.cloneNode(false);
          for (const attr of Array.from(clone.attributes)) {
            if (/^style$/i.test(attr.name) || /^data-/i.test(attr.name)) clone.removeAttribute(attr.name);
          }
          if (clone.getAttribute("class") && clone.getAttribute("class").length > 80) {
            clone.setAttribute("class", clone.getAttribute("class").slice(0, 80) + "…");
          }
          const open = clone.outerHTML.replace(/<\/[a-z-]+>$/i, "");
          const text = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80);
          return (open + text + "</" + el.tagName.toLowerCase() + ">").slice(0, 220);
        } catch (e) {
          return "";
        }
      };

      const out = [];
      for (const el of tracked) {
        if (out.length >= MAX_REPORTED) break;
        try {
          if (!el.isConnected) continue; // detached by a re-render
          const tag = el.tagName.toLowerCase();
          if (tag === "body" || tag === "html") continue;
          if (keyboardUsable(el)) continue;
          if (repeatsALink(el)) continue;
          // parentElement first because the element itself is covered above. // walking from the parent keeps the two filters independent and
          // separately testable.
          let ancestorUsable = false;
          for (let a = el.parentElement; a; a = a.parentElement) {
            if (keyboardUsable(a)) { ancestorUsable = true; break; }
          }
          if (ancestorUsable) continue;
          if (el.querySelector(NATIVE)) continue;
          let childUsable = false;
          for (const c of el.querySelectorAll(TABBABLE)) {
            if (keyboardUsable(c)) { childUsable = true; break; }
          }
          if (childUsable) continue;
          if (repeatsPlay(el)) continue;
          const cs = getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden" || cs.pointerEvents === "none") continue;
          if (parseFloat(cs.opacity) === 0) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 8 || r.height < 8) continue;
          if (r.width * r.height > window.innerWidth * window.innerHeight * 0.5) continue;
          out.push({
            selector: cssPath(el),
            snippet: snippetOf(el),
            tag,
            label: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60),
            // Tab reaches it and Enter does nothing, versus Tab never
            // reaches it. The finding states which.
            focusable: el.matches(TABBABLE),
          });
        } catch (e) {
          // skip a bad element
        }
      }
      return out;
    })()`)) as MouseOnlyControl[];
  } catch (err) {
    logger.warn({ err }, "Mouse-only control probe failed. Reporting without it");
    // null, not [] — a crashed probe must not read as a clean page. The
    // caller records the failure and incompleteChecks discloses it.
    return null;
  }
}

/**
 * Finds places where CSS has reordered controls, so the order you see and the
 * order you tab through disagree (WCAG 2.4.3 Focus Order).
 *
 * The approach is deliberately not geometric guesswork, which is what made
 * earlier attempts at this too noisy to ship. It starts from the cause: only
 * a handful of CSS features can reorder anything — `order`, a reversed
 * flex-direction or flex-wrap, explicit grid placement, and grid-auto-flow:
 * dense. A container using none of them cannot have this fault, and most of
 * the page is dismissed before any measuring happens.
 *
 * Two further constraints came from measuring against real sites, and both
 * removed whole classes of false positive:
 *
 * 1. Two focusable elements must themselves be out of order relative to each
 *    other. Reordering children is common and usually harmless — gov.uk swaps
 *    the image and text of a card, the BBC places grid items explicitly — and
 *    with one focusable per card there is no sequence to get wrong. Requiring
 *    a genuine pair took gov.uk from four findings to none and the BBC from
 *    five. The work is done by the pair comparison below, which cannot fire
 *    on a lone control; the length test is only an early exit.
 *
 * 2. Only elements on the same visual row are compared. Down a column,
 *    reading order is genuinely ambiguous: a three-column footer is read
 *    column by column, so sorting everything row-major reports a fault that
 *    is not there. That was the last false positive standing, on moma.org's
 *    `divided-columns` and kunsthallebern.ch's front page grid.
 *
 * What remains is the case with no ambiguity at all: two controls side by
 * side on one line, where the one that reads first is reached second.
 */
export interface ReadingOrderSignals {
  /** Set when the probe could not run — see the note on incompleteChecks. */
  failed?: boolean;
  reorderedRows: Array<{
    selector: string;
    reason: string;
    firstInDom: string;
    firstOnScreen: string;
  }>;
}

/** Prose from the main content, plus the declared language, for 3.1.5. */
async function collectReadability(page: Page): Promise<ReadabilitySignals> {
  try {
    return (await page.evaluate(String.raw`(() => {
      const __name = (fn) => fn;
      const root =
        document.querySelector("main") ||
        document.querySelector('[role="main"]') ||
        document.querySelector("article") ||
        document.body;
      if (!root) return { text: "", lang: "" };
      const parts = [];
      let total = 0;
      // Paragraphs and list items only. Headings, nav labels and button text
      // are fragments, and counting them as sentences wrecks the average.
      for (const el of Array.from(root.querySelectorAll("p, li"))) {
        if (total > 20000) break;
        if (el.closest("nav, header, footer, aside, form")) continue;
        const t = (el.textContent || "").replace(/\s+/g, " ").trim();
        if (t.length < 40) continue;   // skip captions and stray fragments
        parts.push(t);
        total += t.length;
      }
      return {
        text: parts.join(" "),
        lang: (document.documentElement.getAttribute("lang") || "").toLowerCase().trim(),
      };
    })()`)) as ReadabilitySignals;
  } catch (err) {
    logger.warn({ err }, "Readability probe failed. Reporting without it");
    return { text: "", lang: "", failed: true };
  }
}

async function collectReadingOrder(page: Page): Promise<ReadingOrderSignals> {
  try {
    const reorderedRows = (await page.evaluate(String.raw`(() => {
      const __name = (fn) => fn;
      const FOCUSABLE = 'a[href],button,input:not([type="hidden"]),select,textarea,summary,[tabindex]';
      const out = [];
      const label = (el) => {
        const t = (el.textContent || "").replace(/\s+/g, " ").trim();
        return (t || el.getAttribute("aria-label") || el.getAttribute("title") || el.tagName.toLowerCase()).slice(0, 40);
      };
      for (const el of Array.from(document.querySelectorAll("*"))) {
        if (out.length >= 5) break;
        try {
          const cs = getComputedStyle(el);
          if (!/flex|grid/.test(cs.display)) continue;
          const kids = Array.from(el.children).filter((c) => {
            const k = getComputedStyle(c);
            if (k.position === "absolute" || k.position === "fixed") return false;
            const r = c.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
          if (kids.length < 2) continue;

          // Which reordering feature is in play, if any.
          let reason = "";
          if (/reverse/.test(cs.flexDirection)) reason = "flex-direction: " + cs.flexDirection;
          else if (/reverse/.test(cs.flexWrap)) reason = "flex-wrap: " + cs.flexWrap;
          else if (/dense/.test(cs.gridAutoFlow)) reason = "grid-auto-flow: dense";
          else {
            for (const c of kids) {
              const k = getComputedStyle(c);
              if (k.order && k.order !== "0") { reason = "order: " + k.order; break; }
              if (/grid/.test(cs.display) &&
                  ((k.gridRowStart && k.gridRowStart !== "auto") ||
                   (k.gridColumnStart && k.gridColumnStart !== "auto"))) {
                reason = "explicit grid placement";
                break;
              }
            }
          }
          if (!reason) continue;

          // Focusable descendants, in the order the keyboard will reach them.
          const foci = [];
          for (const c of kids) {
            const found = c.matches(FOCUSABLE) ? [c] : Array.from(c.querySelectorAll(FOCUSABLE));
            for (const f of found) {
              const r = f.getBoundingClientRect();
              if (r.width > 0 && r.height > 0) {
                foci.push({ el: f, top: r.top, left: r.left });
              }
            }
          }
          if (foci.length < 2) continue;

          const rtl = cs.direction === "rtl";
          for (let a = 0; a < foci.length; a++) {
            let hit = null;
            for (let b = a + 1; b < foci.length; b++) {
              const A = foci[a], B = foci[b];
              if (Math.abs(A.top - B.top) > 6) continue; // different rows
              // A is reached first by Tab. If it sits after B along the
              // reading direction, the row is walked backwards.
              const backwards = rtl ? A.left < B.left : A.left > B.left;
              if (backwards && Math.abs(A.left - B.left) > 12) { hit = B; break; }
            }
            if (!hit) continue;
            const parts = [];
            let node = el;
            while (node && node.nodeType === 1 && (parts.length < 6 || document.querySelectorAll(parts.join(" > ")).length > 1)) {
              if (node.id && document.querySelectorAll("#" + CSS.escape(node.id)).length < 2) { parts.unshift("#" + CSS.escape(node.id)); break; }
              let sel = node.tagName.toLowerCase();
              const parent = node.parentElement;
              if (parent) {
                const sib = Array.from(parent.children).filter((c) => c.tagName === node.tagName);
                if (sib.length > 1) sel += ":nth-of-type(" + (sib.indexOf(node) + 1) + ")";
              }
              parts.unshift(sel);
              node = parent;
            }
            out.push({
              selector: parts.join(" > "),
              reason,
              firstInDom: label(foci[a].el),
              firstOnScreen: label(hit.el),
            });
            break;
          }
        } catch (e) {
          // skip a bad container
        }
      }
      return out;
    })()`)) as ReadingOrderSignals["reorderedRows"];
    return { reorderedRows };
  } catch (err) {
    logger.warn({ err }, "Reading-order probe failed. Reporting without it");
    return { reorderedRows: [], failed: true };
  }
}

/**
 * Re-renders the page as two kinds of user actually receive it, by switching
 * the media features Chromium exposes and re-reading what changed.
 *
 * Everything here was measured rather than assumed, on a fixture built for
 * the purpose. Under `forced-colors: active`:
 *
 *   box-shadow      -> none          (removed outright)
 *   background-image-> none          (removed outright)
 *   background-color-> system Canvas (every author colour collapses to one)
 *   border-color    -> system text colour
 *   outline         -> kept, recoloured
 *
 * Which is the whole finding: an outline is the only focus indicator that
 * survives. A ring drawn with box-shadow — the single most popular way to do
 * it — is simply not there for someone using Windows High Contrast, and
 * neither is one drawn by swapping a background or border colour, because
 * both states end up the same system colour.
 *
 * Under `prefers-reduced-motion: reduce` nothing is forced at all: the page's
 * own stylesheet either answers or it does not. That is what makes it worth
 * measuring instead of inferring. The existing check searches stylesheets for
 * the string "prefers-reduced-motion" and believes any match, so one
 * unrelated media query anywhere marks a page as respecting a preference it
 * may still ignore on the animation that matters. Asking the page directly
 * replaces a guess with an observation.
 */
export interface UserPreferenceSignals {
  /** Animations still running when reduced motion is asked for. */
  motionIgnoringPreference: Array<{ selector: string; tag: string; animationName: string }>;
  /** Controls whose only visible content is a CSS background image. */
  iconLostInForcedColors: Array<{ selector: string; tag: string; snippet: string }>;
  failed?: boolean;
}

async function probeUserPreferences(
  page: Page,
  animated: Array<{ selector: string; tag: string; animationName: string }>
): Promise<UserPreferenceSignals> {
  const empty: UserPreferenceSignals = {
    motionIgnoringPreference: [],
    iconLostInForcedColors: [],
  };
  // Which controls are drawn only with a CSS background image, read while
  // the page is still rendering normally.
  //
  // This half has to happen first, and getting it wrong was instructive:
  // the check originally ran only under forced colours and flagged any
  // control computing `background-image: none`, on the reasoning that the
  // mode had removed it. It had not — that value is equally true of an
  // element that never had a background image, and on kunsthallebern.ch it
  // reported six `absolute inset-0` overlay links, the stretched-link
  // pattern where a transparent anchor covers a card whose picture and text
  // are siblings. Nothing was lost there because nothing was ever drawn.
  // A disappearance can only be established by seeing the thing first.
  const CANDIDATES = String.raw`(() => {
    const __name = (fn) => fn;
    const out = [];
    const controls = Array.from(
      document.querySelectorAll('button, a[href], [role="button"], summary')
    );
    for (const el of controls) {
      if (out.length >= 8) break;
      try {
        const cs = getComputedStyle(el);
        if (cs.backgroundImage === "none") continue; // nothing to lose
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) continue;
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        if ((el.textContent || "").trim().length > 0) continue;
        if (el.querySelector("img, svg, picture, video, canvas")) continue;
        const glyph = (c) => c && c !== "none" && c !== "normal" && c !== '""';
        if (glyph(getComputedStyle(el, "::before").content)) continue;
        if (glyph(getComputedStyle(el, "::after").content)) continue;
        const parts = [];
        let node = el;
        while (node && node.nodeType === 1 && (parts.length < 6 || document.querySelectorAll(parts.join(" > ")).length > 1)) {
          if (node.id && document.querySelectorAll("#" + CSS.escape(node.id)).length < 2) { parts.unshift("#" + CSS.escape(node.id)); break; }
          let sel = node.tagName.toLowerCase();
          const parent = node.parentElement;
          if (parent) {
            const sib = Array.from(parent.children).filter((c) => c.tagName === node.tagName);
            if (sib.length > 1) sel += ":nth-of-type(" + (sib.indexOf(node) + 1) + ")";
          }
          parts.unshift(sel);
          node = parent;
        }
        const name = el.getAttribute("aria-label") || el.getAttribute("title") || "";
        const tag = el.tagName.toLowerCase();
        out.push({
          selector: parts.join(" > "),
          tag,
          snippet: "<" + tag + (name ? ' aria-label="' + name + '"' : "") + "></" + tag + ">",
        });
      } catch (e) {
        // skip
      }
    }
    return out;
  })()`;

  try {
    const candidates = (await page.evaluate(CANDIDATES)) as UserPreferenceSignals["iconLostInForcedColors"];

    // 1. Ask for reduced motion and see which animations carry on regardless.
    //
    // No wait afterwards, and that is measured rather than assumed. There
    // used to be 250ms here "to let the cascade re-resolve", which was a
    // guess: emulateMedia is awaited, and getComputedStyle forces a style
    // flush before it returns anything, so a computed value read after it is
    // never stale. Tested against the fixture at 0, 10, 25, 50, 100 and
    // 250ms — the reduced-motion and forced-colours results were identical at
    // every one, including none at all. Two of these cost half a second of
    // every scan for nothing.
    await page.emulateMedia({ reducedMotion: "reduce" });
    const stillMoving = await page.evaluate(
      (items) => {
        const out: Array<{ selector: string; tag: string; animationName: string }> = [];
        for (const item of items) {
          try {
            const el = document.querySelector(item.selector);
            if (!el) continue;
            const cs = getComputedStyle(el);
            // Respecting the preference means the animation stops. Any of
            // these is a stop: the name is dropped, the duration collapses,
            // or it is explicitly paused.
            const name = cs.animationName;
            const stopped =
              name === "none" ||
              name === "" ||
              parseFloat(cs.animationDuration) === 0 ||
              cs.animationPlayState === "paused";
            if (!stopped) {
              out.push({ selector: item.selector, tag: item.tag, animationName: name });
            }
          } catch {
            // skip
          }
        }
        return out;
      },
      animated.filter((a) => a.animationName && a.animationName !== "none")
    );

    // 2. Now switch to forced colours and confirm each candidate actually
    //    lost its image. Only a before-and-after establishes that.
    await page.emulateMedia({ reducedMotion: "no-preference", forcedColors: "active" });
    const lostIcons = await page.evaluate(
      (items) => {
        const out: typeof items = [];
        for (const item of items) {
          try {
            const el = document.querySelector(item.selector);
            if (!el) continue;
            // It had one a moment ago; if it has none now, the mode took it.
            if (getComputedStyle(el).backgroundImage === "none") out.push(item);
          } catch {
            // skip
          }
        }
        return out;
      },
      candidates
    );

    return {
      motionIgnoringPreference: stillMoving as UserPreferenceSignals["motionIgnoringPreference"],
      iconLostInForcedColors: lostIcons as UserPreferenceSignals["iconLostInForcedColors"],
    };
  } catch (err) {
    logger.warn({ err }, "User-preference probe failed. Reporting without it");
    return { ...empty, failed: true };
  } finally {
    // Always hand the page back as it was found; the dialog probe runs next.
    await page.emulateMedia({ reducedMotion: null, forcedColors: null }).catch(() => {});
  }
}

/**
 * Drives a real keyboard at a modal that is already open, and reports what
 * happens. Covers the last three items of the keyboard checklist: focus moves
 * into the dialog, Escape closes it, and closing leaves focus somewhere sane.
 *
 * Only dialogs already open when the page loads are probed — cookie walls,
 * newsletter overlays, age gates. That is a real limitation and it is
 * deliberate: reaching a dialog that opens on click means clicking a control
 * on somebody else's site, and a scan should not be pressing buttons whose
 * effects it cannot predict. What is covered is the case that blocks people
 * before they have done anything at all, which is also the most common.
 *
 * Runs last in the pipeline, after the mobile pass, because it is the only
 * step that deliberately changes the page: dismissing a cookie banner would
 * otherwise alter what every later layer measures.
 */
export interface DialogKeyboardResult {
  selector: string;
  role: string;
  /** Was focus inside the dialog while it was open? */
  focusMovedIn: boolean;
  closedByEscape: boolean;
  /** Only measured when Escape failed: can Tab move focus out at all? */
  focusEscapes: boolean;
  /**
   * Tab was seen to go from inside the dialog to outside it. focusEscapes is
   * also true when focus stood elsewhere on the page and never went in, which
   * says nothing about getting out.
   */
  tabLeftFromInside?: boolean;
  /** Only meaningful when it closed: focus fell back to nothing. */
  focusLostAfterClose: boolean;
  /**
   * Only measured when Escape failed and Tab never left: the words of a
   * control inside it that Tab reached and Enter then closed the pop-up
   * with. A banner whose "Decline" button works from the keyboard is no
   * trap, however Tab cycles inside it.
   */
  keyboardExit?: string;
}

/**
 * A dialog the scan opened itself, from a control on the page, with the
 * keyboard: focus on the opener, Enter, then the name read off the open
 * dialog, Escape, and where focus went. The dialogs read at load are only
 * the ones already in the document; an account or newsletter dialog built
 * on demand is not there until something opens it.
 */
export interface DialogOpenerResult {
  openerSelector: string;
  openerText: string;
  dialogSelector: string;
  /** The open dialog's name, resolved; empty when it has none. */
  name: string;
  /** aria-labelledby ids that are not in the document. */
  brokenLabelledBy: string[];
  focusMovedIn: boolean;
  closedByEscape: boolean;
  /** Closed by one of its own controls pressed with Enter, when Escape did not. */
  closedBy?: string;
  /** Where focus stood after it closed; null when it never closed. */
  focusAfterClose: "opener" | "body" | "elsewhere" | null;
}

export interface DisclosureActivation {
  /** Controls activated and cleanly restored, with what happened. */
  results: Array<{
    selector: string;
    tag: string;
    /** Which ARIA state the control claims: expanded, pressed, checked, or
     *  a <details> open flag. Named so a finding can say which one lied. */
    stateName: string;
    /** That state's value before and after activation. */
    before: string;
    after: string;
    /** Whether the thing this control governs visibly changed — the panel
     *  named by aria-controls, or, for a toggle, the control's own rendered
     *  state. Never a page-global measurement: see the read function. */
    domChanged: boolean;
    restored: boolean;
  }>;
  /** True when a control navigated and the pass had to go back and stop. */
  navigated: boolean;
}

/**
 * Presses Enter (then Space) on up to eight provably-inert controls that
 * announce a state, and reads whether the announcement follows.
 *
 * Two families, because they prove causality differently:
 *
 *   DISCLOSURES — <summary>, and buttons carrying aria-expanded. When
 *   aria-controls names a panel, that panel's own visibility and size are
 *   the evidence. Without it there is nothing this pass can honestly point
 *   at, so the control is still activated and restored but makes no claim.
 *
 *   TOGGLES — role="switch", role="checkbox", aria-pressed, aria-checked.
 *   A toggle IS its own panel: the thing that should change is the control,
 *   so its own rendered signature is the evidence and no aria-controls is
 *   needed. This is the family the first version could not reach at all.
 *
 * Space follows Enter because for a switch or checkbox Space is the
 * conventional key and Enter is not required — concluding "dead control"
 * from Enter alone would fail correctly built toggles.
 *
 * Native inputs are excluded: the browser owns their state, and a checkbox
 * that does not toggle is a browser bug, not a page's. Forms are excluded
 * because Enter submits them. Disabled controls are excluded because they
 * are supposed to do nothing.
 */
/* Its own budget, measured rather than guessed. Widening the pass from five
   disclosures to eight controls with a Space fallback took dr.dk's activation
   phase from 3ms to 3,991ms — real money against a 40s render. Six seconds is
   above the worst case seen and still small enough that a slow page loses the
   tail of this pass rather than the whole scan; the hard deadline wins
   whenever the render is already late. */
const ACTIVATION_BUDGET_MS = 6_000;

async function probeDisclosureActivation(
  page: Page,
  hardDeadline: number
): Promise<DisclosureActivation> {
  const urlBefore = page.url();
  const results: DisclosureActivation["results"] = [];
  let navigated = false;
  const deadline = Math.min(Date.now() + ACTIVATION_BUDGET_MS, hardDeadline);

  const targets = await page.evaluate(() => {
    const found: Array<{ selector: string; tag: string }> = [];
    const seen = new Set<Element>();
    const push = (el: Element) => {
      if (found.length >= 8 || seen.has(el)) return;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") return;
      if (el.closest("form")) return;
      // A disabled control doing nothing is correct behaviour, not a lie.
      if ((el as HTMLButtonElement).disabled === true) return;
      if (el.getAttribute("aria-disabled") === "true") return;
      // The browser owns a native input's state.
      if (el.tagName === "INPUT" || el.tagName === "SELECT" || el.tagName === "TEXTAREA") return;
      seen.add(el);
      const parts: string[] = [];
      let node: Element | null = el;
      while (node && node.nodeType === 1 && (parts.length < 6 || document.querySelectorAll(parts.join(" > ")).length > 1)) {
        if (node.id && document.querySelectorAll("#" + CSS.escape(node.id)).length < 2) {
          parts.unshift("#" + CSS.escape(node.id));
          break;
        }
        let sel = node.tagName.toLowerCase();
        const parent: Element | null = node.parentElement;
        if (parent) {
          const tag = node.tagName;
          const siblings = Array.from(parent.children).filter((c: Element) => c.tagName === tag);
          if (siblings.length > 1) sel += ":nth-of-type(" + (siblings.indexOf(node) + 1) + ")";
        }
        parts.unshift(sel);
        node = parent;
      }
      found.push({ selector: parts.join(" > "), tag: el.tagName.toLowerCase() });
    };
    // Toggles first: they are the family that proves itself, so they get the
    // cap's places before the disclosures that may turn out to have nothing
    // to point at.
    for (const el of Array.from(
      document.querySelectorAll('[role="switch"], [role="checkbox"], [aria-pressed], [aria-checked]')
    )) {
      push(el);
    }
    for (const el of Array.from(document.querySelectorAll("summary"))) push(el);
    for (const el of Array.from(document.querySelectorAll("button[aria-expanded]"))) push(el);
    return found;
  });

  for (const t of targets) {
    // Out of time rather than out of controls. Every result already gathered
    // stands; the untouched ones simply were not measured, which is the same
    // shape as any other probe running short.
    if (Date.now() > deadline) break;
    const read = () =>
      page.evaluate((sel: string) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        // Which state this control claims. A <details> keeps its truth in a
        // property rather than an attribute; everything else names one.
        let stateName = "aria-expanded";
        let state: string;
        if (el.tagName.toLowerCase() === "summary") {
          stateName = "open";
          state = String((el.closest("details") as HTMLDetailsElement | null)?.open ?? false);
        } else if (el.hasAttribute("aria-expanded")) {
          state = el.getAttribute("aria-expanded") ?? "";
        } else if (el.hasAttribute("aria-pressed")) {
          stateName = "aria-pressed";
          state = el.getAttribute("aria-pressed") ?? "";
        } else {
          stateName = "aria-checked";
          state = el.getAttribute("aria-checked") ?? "";
        }

        // A toggle is its own panel: the thing that should visibly change is
        // the control. Its rendered signature is therefore the evidence, and
        // needs no aria-controls — which is what put every switch, checkbox
        // and pressed-button beyond the first version's reach.
        const r = el.getBoundingClientRect();
        const ecs = getComputedStyle(el);
        const selfSignature = `${el.innerHTML.length}:${Math.round(r.width)}x${Math.round(r.height)}:${ecs.backgroundColor}:${ecs.borderTopColor}:${ecs.color}`;
        // Causality is judged on the CONTROLLED panel, not on the page. The
        // first version compared body.innerHTML.length before and after, so
        // an ad rotating anywhere in the 250ms window made an Enter-inert
        // button read as "the panel opened and the state lied" — a serious
        // 4.1.2 claim manufactured by an unrelated ticker. aria-controls
        // names the panel; only its own visibility and size count.
        let panelSignature: string | null = null;
        const controls = (el.getAttribute("aria-controls") ?? "").trim();
        if (controls) {
          panelSignature = controls
            .split(/\s+/)
            .map((id) => {
              const panel = document.getElementById(id);
              if (!panel) return id + ":absent";
              const r = panel.getBoundingClientRect();
              const cs = getComputedStyle(panel);
              return `${id}:${panel.hidden}:${cs.display}:${cs.visibility}:${Math.round(r.width)}x${Math.round(r.height)}`;
            })
            .join("|");
        }
        return { stateName, state, panelSignature, selfSignature };
      }, t.selector);

    try {
      // Focus first, then the reading. The other way round, a :focus colour
      // was a change between the two readings, so a button that did nothing
      // was carded as one whose state lies.
      await page.evaluate((sel: string) => {
        (document.querySelector(sel) as HTMLElement | null)?.focus();
      }, t.selector);
      await page.waitForTimeout(150);
      const before = await read();
      if (!before) continue;
      const navigatedAway = async () => {
        if (page.url() === urlBefore) return false;
        // A "control" that navigates. Undo it and stop pressing things.
        navigated = true;
        await page.goBack({ waitUntil: "domcontentloaded" }).catch(() => {});
        // Back is not always the page: a redirect in the history, or a
        // site that rewrote the entry, leaves the browser somewhere else,
        // and every probe after this one would measure that page instead.
        if (page.url() !== urlBefore) {
          await page.goto(urlBefore, { waitUntil: "domcontentloaded" }).catch(() => {});
        }
        await page.waitForTimeout(500);
        return true;
      };

      await page.keyboard.press("Enter");
      await page.waitForTimeout(250);
      if (await navigatedAway()) break;
      let after = await read();
      if (!after) continue;

      // Space, when Enter moved nothing. For a switch or checkbox Space is
      // the conventional activation key and Enter is not required, so a
      // correctly built toggle would be called dead on the Enter press
      // alone. Skipped whenever Enter already worked, which is the common
      // case and keeps the pass's cost where it was.
      let usedKey = "Enter";
      // "Enter did nothing" means nothing moved — the state, the control,
      // AND the panel it names. Testing only the first two pressed Space on
      // a control whose panel had just opened, which clicked it shut again
      // and erased the very evidence the pass came for: the fixture's
      // aria-expanded liar went undetected until this condition matched the
      // sentence above it.
      const nothingMoved =
        after.state === before.state &&
        after.selfSignature === before.selfSignature &&
        after.panelSignature === before.panelSignature;
      if (nothingMoved) {
        await page.keyboard.press(" ");
        await page.waitForTimeout(250);
        if (await navigatedAway()) break;
        const afterSpace = await read();
        if (afterSpace) {
          after = afterSpace;
          usedKey = " ";
        }
      }

      let restored = false;
      if (after.state !== before.state) {
        // The second press goes to the control, not to wherever the first
        // one sent focus. bundesregierung.de's search toggle moves focus
        // into the search field it opens; Enter there submitted the form,
        // the pass ended on the results page without noticing, and the
        // text-resize and phone-width contrast probes then ran on a page
        // that was still loading and had no axe in it.
        await page.evaluate((sel: string) => {
          (document.querySelector(sel) as HTMLElement | null)?.focus();
        }, t.selector);
        await page.keyboard.press(usedKey);
        await page.waitForTimeout(200);
        if (await navigatedAway()) break;
        const back = await read();
        restored = back?.state === before.state;
      } else if (after.panelSignature !== before.panelSignature) {
        // The panel opened and the state did not say so. That is the finding,
        // and the panel still has to be closed: left open, it covered the
        // controls the next readings were about.
        await page.evaluate((sel: string) => {
          (document.querySelector(sel) as HTMLElement | null)?.focus();
        }, t.selector);
        await page.keyboard.press(usedKey);
        await page.waitForTimeout(200);
        if (await navigatedAway()) break;
        restored = (await read())?.panelSignature === before.panelSignature;
      } else {
        restored = true; // nothing changed, nothing to restore
      }
      results.push({
        selector: t.selector,
        tag: t.tag,
        stateName: before.stateName,
        before: before.state,
        after: after.state,
        // Two evidence paths, both scoped to what this control governs: the
        // panel it names, or — for a toggle, which IS its own panel — its
        // own rendered signature, which counts for nothing else: a button
        // that shades itself on a press has not opened anything. A
        // disclosure with no resolvable panel makes no claim at all rather
        // than guessing from page churn.
        domChanged:
          (before.panelSignature !== null &&
            after.panelSignature !== null &&
            after.panelSignature !== before.panelSignature) ||
          (/^aria-(pressed|checked)$/.test(before.stateName) && after.selfSignature !== before.selfSignature),
        restored,
      });
    } catch {
      // One bad control must not cost the pass.
    }
  }
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
  return { results, navigated };
}


/**
 * Press the pop-up's own controls with Enter, as a keyboard user would, and
 * report the first that closed it. Only controls the keyboard can reach
 * (focusable, not disabled, on screen) are tried; focus is put on each
 * directly, which is where Tab would have left it. A press that navigates
 * away is undone with Back and not counted.
 */
async function tryKeyboardExit(
  page: Page,
  selector: string,
  inspect: (s: string) => Promise<{ visible: boolean; focusInside: boolean; activeIsBody: boolean }>
): Promise<{ text: string; focusLost: boolean } | null> {
  const candidates = (await page
    .evaluate(toBrowserScript(([sel]: [string]) => {
      const root = document.querySelector(sel);
      if (!root) return [];
      const name = (el: Element) =>
        (
          el.getAttribute("aria-label") ||
          (el as HTMLElement).innerText ||
          el.getAttribute("title") ||
          (el as HTMLInputElement).value ||
          ""
        )
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 80);
      const els = Array.from(
        root.querySelectorAll<HTMLElement>('button, [role="button"], a[href], input[type="button"], input[type="submit"]')
      );
      const reachable = els
        .map((el, index) => ({ el, index }))
        .filter(({ el }) => {
          if ((el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") return false;
          if (el.tabIndex < 0) return false;
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return cs.visibility !== "hidden" && cs.display !== "none" && r.width > 0 && r.height > 0;
        });
      const rank = (t: string) =>
        /(?<!\p{L})(close|dismiss|reject|decline|refuse|deny|no thanks|not now|necessary only|only necessary|ablehnen|schlie(ß|ss)en|refuser|fermer|weigeren|sluiten|rechazar|cerrar|rifiuta|chiudi|×|✕)(?!\p{L})/iu.test(t)
          ? 0
          : /(?<!\p{L})(accept|agree|allow|ok|okay|got it|continue|akzeptieren|accepter|accepteren|aceptar|accetta)(?!\p{L})/iu.test(t)
            ? 1
            : 2;
      return reachable
        .map(({ el, index }) => ({ index, text: name(el), r: rank(name(el)), link: el.tagName === "A" }))
        // A link is the last resort: it is the control most likely to leave the page.
        .sort((a, b) => a.r - b.r || Number(a.link) - Number(b.link))
        .filter((c) => c.r < 2 || !c.link)
        .slice(0, 4)
        .map(({ index, text }) => ({ index, text }));
    }, [selector]))
    .catch(() => [])) as Array<{ index: number; text: string }>;

  for (const c of candidates) {
    const url = page.url();
    try {
      const focused = await page.evaluate(
        ([sel, i]) => {
          const root = document.querySelector(sel);
          const el = root?.querySelectorAll<HTMLElement>(
            'button, [role="button"], a[href], input[type="button"], input[type="submit"]'
          )[i];
          if (!el) return false;
          el.focus();
          return document.activeElement === el || el.contains(document.activeElement);
        },
        [selector, c.index] as const
      );
      if (!focused) continue;
      await page.keyboard.press("Enter");
      await page.waitForTimeout(450);
      if (page.url() !== url) {
        await page.goBack({ timeout: 4000 }).catch(() => undefined);
        await page.waitForTimeout(300);
        continue;
      }
      const after = await inspect(selector);
      if (!after.visible) return { text: c.text || "a button", focusLost: after.activeIsBody };
    } catch {
      // A control that throws tells us nothing; try the next.
    }
  }
  return null;
}

async function probeDialogKeyboard(
  page: Page,
  dialogs: Array<{ selector: string; hasFocusInside: boolean }>
): Promise<DialogKeyboardResult[]> {
  if (dialogs.length === 0) return [];
  // Whether the element is still on screen, and whether focus sits inside it.
  const inspect = (selector: string) =>
    page.evaluate(
      ([sel]) => {
        const el = document.querySelector(sel);
        if (!el) return { visible: false, focusInside: false, activeIsBody: true };
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const visible =
          cs.display !== "none" &&
          cs.visibility !== "hidden" &&
          parseFloat(cs.opacity) > 0 &&
          r.width > 0 &&
          r.height > 0;
        let active: Element | null = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        return {
          visible,
          focusInside: !!active && el.contains(active),
          activeIsBody: !active || active === document.body || active === document.documentElement,
        };
      },
      [selector] as const
    );

  const results: DialogKeyboardResult[] = [];
  for (const dialog of dialogs.slice(0, 2)) {
    const selector = dialog.selector;
    try {
      const before = await inspect(selector);
      if (!before.visible) continue; // never opened, or already dismissed

      const role = await page
        .evaluate(([s]) => document.querySelector(s)?.getAttribute("role") ?? "", [selector] as const)
        .catch(() => "");

      await page.keyboard.press("Escape");
      await page.waitForTimeout(450); // closing is usually animated
      const after = await inspect(selector);

      if (!after.visible) {
        results.push({
          selector,
          role,
          focusMovedIn: dialog.hasFocusInside,
          closedByEscape: true,
          focusEscapes: true,
          focusLostAfterClose: after.activeIsBody,
        });
        continue;
      }

      // Escape did nothing. Whether that is merely awkward or an outright
      // trap depends on one further question: can the keyboard get out at
      // all? Tab around and find out, rather than assuming either way.
      let focusEscapes = false;
      let wasInside = after.focusInside;
      for (let i = 0; i < 15; i++) {
        await page.keyboard.press("Tab");
        const probe = await inspect(selector);
        wasInside ||= probe.focusInside;
        if (!probe.focusInside && !probe.activeIsBody) {
          focusEscapes = true;
          break;
        }
      }
      // Tab never left. Before calling that a trap, try the way out a person
      // would: the controls Tab reached inside the pop-up, pressed with
      // Enter. Holding focus inside a modal is correct; it is a trap only
      // when none of its own controls closes it. Close and refuse first, then
      // the rest, and at most four: each press can change the page.
      let keyboardExit: string | undefined;
      let focusLostAfterClose = false;
      if (!focusEscapes) {
        const exit = await tryKeyboardExit(page, selector, inspect);
        if (exit) {
          keyboardExit = exit.text;
          focusLostAfterClose = exit.focusLost;
        }
      }
      results.push({
        selector,
        role,
        focusMovedIn: dialog.hasFocusInside,
        closedByEscape: false,
        focusEscapes: focusEscapes || !!keyboardExit,
        tabLeftFromInside: focusEscapes && wasInside,
        focusLostAfterClose,
        ...(keyboardExit ? { keyboardExit } : {}),
      });
    } catch {
      // A dialog that tears itself down mid-probe tells us nothing; skip it.
    }
  }
  return results;
}

// The openers the dialog pass presses. Marked dialog triggers first; then
// buttons whose whole words name the dialogs sites build on demand (account,
// sign-in, newsletter). Buttons and script links only: a real link leaves
// the page. Never a control inside a pop-up already open, such as the
// consent banner, which the arrival probe has handled.
const OPENER_WORDS =
  "create account|create an account|sign up|register|log in|login|sign in|subscribe|newsletter|contact us|get started" +
  "|konto erstellen|registrieren|anmelden|einloggen|créer un compte|s'inscrire|se connecter" +
  "|account aanmaken|inloggen|aanmelden|crear cuenta|registrarse|iniciar sesión";

// Shared by the two in-page functions below; each carries its own copy,
// since a page script cannot close over anything.
function findDialogOpenersInPage(words: string): Array<{ selector: string; text: string }> {
  function cssPath(el: Element): string {
    if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length < 2) return `#${CSS.escape(el.id)}`;
    const parts: string[] = [];
    let node: Element | null = el;
    while (node && node.nodeType === 1 && (parts.length < 6 || document.querySelectorAll(parts.join(" > ")).length > 1)) {
      let sel = node.tagName.toLowerCase();
      const parent: Element | null = node.parentElement;
      if (parent) {
        const tag = node.tagName;
        const sibs = Array.from(parent.children).filter((c) => c.tagName === tag);
        if (sibs.length > 1) sel += `:nth-of-type(${sibs.indexOf(node) + 1})`;
      }
      parts.unshift(sel);
      node = parent;
    }
    return parts.join(" > ");
  }
  function shown(el: Element): boolean {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity) > 0 && r.width > 0 && r.height > 0;
  }
  const openDialogs = Array.from(
    document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open], [aria-modal="true"]')
  ).filter(shown);
  const wordRe = new RegExp(`^\\s*(?:${words})\\s*$`, "iu");
  const marked =
    '[aria-haspopup="dialog"], [data-bs-toggle="modal"], [data-toggle="modal"], [popovertarget], [data-micromodal-trigger], [data-a11y-dialog-show]';
  const out: Array<{ selector: string; text: string; rank: number }> = [];
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('button, [role="button"], a, input[type="button"]'))) {
    if (out.length >= 12) break;
    if (openDialogs.some((d) => d.contains(el))) continue;
    if (!shown(el) || el.tabIndex < 0 || (el as HTMLButtonElement).disabled) continue;
    if (el.tagName === "A") {
      const href = (el.getAttribute("href") ?? "").trim();
      if (href && href !== "#" && !/^javascript:/i.test(href) && el.getAttribute("role") !== "button") continue;
    }
    const isMarked = el.matches(marked);
    // A form's own submit button submits; it is not an opener.
    if (!isMarked && el.closest("form") && el.matches('[type="submit"], button:not([type])')) continue;
    const text = (el.getAttribute("aria-label") || el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!isMarked && !wordRe.test(text)) continue;
    out.push({ selector: cssPath(el), text, rank: isMarked ? 0 : 1 });
  }
  return out
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 3)
    .map((o) => ({ selector: o.selector, text: o.text }));
}

// What the page shows right now: every open dialog with its name resolved,
// and where focus is relative to a given opener.
function readOpenDialogsInPage(opener: string): {
  dialogs: Array<{ selector: string; name: string; broken: string[]; focusInside: boolean }>;
  activeIsBody: boolean;
  onOpener: boolean;
} {
  function cssPath(el: Element): string {
    if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length < 2) return `#${CSS.escape(el.id)}`;
    const parts: string[] = [];
    let node: Element | null = el;
    while (node && node.nodeType === 1 && (parts.length < 6 || document.querySelectorAll(parts.join(" > ")).length > 1)) {
      let sel = node.tagName.toLowerCase();
      const parent: Element | null = node.parentElement;
      if (parent) {
        const tag = node.tagName;
        const sibs = Array.from(parent.children).filter((c) => c.tagName === tag);
        if (sibs.length > 1) sel += `:nth-of-type(${sibs.indexOf(node) + 1})`;
      }
      parts.unshift(sel);
      node = parent;
    }
    return parts.join(" > ");
  }
  function shown(el: Element): boolean {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity) > 0 && r.width > 0 && r.height > 0;
  }
  let active: Element | null = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  const activeIsBody = !active || active === document.body || active === document.documentElement;
  const openerEl = document.querySelector(opener);
  const open = Array.from(
    document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open], [aria-modal="true"]')
  ).filter(shown);
  // The outermost only: a dialog role nested in another is the same pop-up.
  const outer = open.filter((d) => !open.some((o) => o !== d && o.contains(d)));
  const dialogs = outer.map((d) => {
    const ids = (d.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean);
    const broken = ids.filter((id) => !document.getElementById(id));
    const labelled = ids
      .map((id) => (document.getElementById(id)?.textContent ?? "").trim())
      .join(" ")
      .trim();
    const name = ((d.getAttribute("aria-label") ?? "").trim() || labelled || (d.getAttribute("title") ?? "").trim()).slice(0, 120);
    return { selector: cssPath(d), name, broken, focusInside: !!active && d.contains(active) };
  });
  return {
    dialogs,
    activeIsBody,
    onOpener: !!openerEl && !!active && (active === openerEl || openerEl.contains(active)),
  };
}

/**
 * Open up to three dialogs from their openers with the keyboard, and for
 * each read the name, close it with Escape (or its own close control), and
 * see where focus lands. A press that leaves the page is undone with Back.
 * Stops as soon as a dialog cannot be closed, since everything after it
 * would be measured behind the pop-up.
 */
async function probeDialogOpeners(page: Page, budgetMs: number): Promise<DialogOpenerResult[]> {
  const deadline = Date.now() + budgetMs;
  const openers = (await page
    .evaluate(toBrowserScript(findDialogOpenersInPage, OPENER_WORDS))
    .catch(() => [])) as Array<{ selector: string; text: string }>;
  const read = (opener: string) =>
    page.evaluate(toBrowserScript(readOpenDialogsInPage, opener)) as Promise<ReturnType<typeof readOpenDialogsInPage>>;
  const results: DialogOpenerResult[] = [];

  for (const opener of openers) {
    if (Date.now() > deadline - 1500) break;
    const url = page.url();
    try {
      const before = await read(opener.selector);
      const already = new Set(before.dialogs.map((d) => d.selector));
      const focused = await page.evaluate(
        ([sel]) => {
          const el = document.querySelector<HTMLElement>(sel);
          el?.focus();
          return !!el && document.activeElement === el;
        },
        [opener.selector] as const
      );
      if (!focused) continue;
      await page.keyboard.press("Enter");
      await page.waitForTimeout(700); // dialogs fade or slide in
      if (page.url() !== url) {
        await page.goBack({ timeout: 4000 }).catch(() => undefined);
        await page.waitForTimeout(400);
        continue;
      }
      const opened = await read(opener.selector);
      const dialog = opened.dialogs.find((d) => !already.has(d.selector));
      if (!dialog) {
        // Opened nothing a dialog role marks (a menu, a section, nothing).
        // Escape tidies up after a menu and changes nothing otherwise.
        await page.keyboard.press("Escape");
        await page.waitForTimeout(200);
        continue;
      }

      await page.keyboard.press("Escape");
      await page.waitForTimeout(450);
      let after = await read(opener.selector);
      const closedByEscape = !after.dialogs.some((d) => d.selector === dialog.selector);
      let closedBy: string | undefined;
      if (!closedByEscape) {
        const exit = await tryKeyboardExit(page, dialog.selector, async (sel) => {
          const r = await read(opener.selector);
          const d = r.dialogs.find((x) => x.selector === sel);
          return { visible: !!d, focusInside: !!d?.focusInside, activeIsBody: r.activeIsBody };
        });
        if (exit) {
          closedBy = exit.text;
          after = await read(opener.selector);
        }
      }
      const closed = closedByEscape || !!closedBy;
      results.push({
        openerSelector: opener.selector,
        openerText: opener.text,
        dialogSelector: dialog.selector,
        name: dialog.name,
        brokenLabelledBy: dialog.broken,
        focusMovedIn: dialog.focusInside,
        closedByEscape,
        ...(closedBy ? { closedBy } : {}),
        focusAfterClose: !closed ? null : after.onOpener ? "opener" : after.activeIsBody ? "body" : "elsewhere",
      });
      if (!closed) break;
    } catch {
      // A page that tears down mid-press tells us nothing about this opener.
    }
  }
  return results;
}

export class RebindingDetectedError extends Error {
  constructor(host: string, ip: string) {
    super(`Blocked mid-navigation: ${host} resolved to a private/internal address (${ip})`);
    this.name = "RebindingDetectedError";
  }
}

// Thrown when the target site refuses the scanner (bot protection, WAF,
// geo-block). Without this, the scan would dutifully analyze the "Access
// Denied" error page itself and return a report about a page the site's
// real visitors never see — worse than failing, because it looks like a
// genuine result.
//
// The reason travels as data as well as a sentence: the widget words it in
// the reader's language, and only English survives a sentence built here.
export type BlockReason =
  | { kind: "refused"; status: number }
  | { kind: "challenge"; label: string };

export class SiteBlockedError extends Error {
  constructor(
    readonly host: string,
    readonly reason: BlockReason
  ) {
    super(
      reason.kind === "refused"
        ? `${host} refused our scanner (HTTP ${reason.status}). This says nothing about how accessible the site is.`
        : `${host} showed "${reason.label}" instead of the page. This says nothing about how accessible the site is.`
    );
    this.name = "SiteBlockedError";
  }
}

// Thrown when the page itself answers with an error: no page at that
// address, a login wall, a fault on the server. Not a block, so not the
// block's advice: telling someone with a typo to allowlist our scanner sends
// them to their firewall for a mistake in the address.
export class PageStatusError extends Error {
  constructor(
    readonly host: string,
    readonly status: number
  ) {
    super(
      status === 404 || status === 410
        ? `There is no page at that address (HTTP ${status}). Check the address and try again.`
        : status === 401
          ? `That page asks for a login first (HTTP ${status}). Use the form's login option to sign in with a test account.`
          : `${host} answered with an error (HTTP ${status}) instead of the page, so there was nothing to check. Try again in a few minutes.`
    );
    this.name = "PageStatusError";
  }
}

// Block and challenge pages that come back with HTTP 200 anyway, which most
// WAFs do. Deliberately specific phrases rather than generic words, so a
// legitimate article *about* CAPTCHAs never matches.
//
// Checked against the body text as well as the title, because a challenge
// page often keeps the site's ordinary title while the body says "Let's
// confirm you are human" — that combination reported a museum site as having
// zero failures when the scanner had never seen the site.
//
// Exported for the test that pins these phrases, so a rewording here has to
// face the list of pages it must and must not match.
export const BLOCK_PAGE_PATTERNS =
  /access denied|attention required|just a moment|pardon our interruption|(?:the )?request (?:is |was )?blocked|are you a robot|(?:verify|confirm|checking) (?:that )?you(?:'re| are)? (?:a )?human|checking your browser|enable javascript and cookies|additional security check|ddos protection|verifying you are human/i;

// A challenge page is characteristically tiny: a line of text, a widget, no
// navigation. Requiring that alongside the wording keeps a real page that
// happens to discuss bot protection from being mistaken for one.
const CHALLENGE_MAX_TEXT_LENGTH = 1200;

export async function renderAndScan(
  url: string,
  // Optional sign-in, applied before navigating. Credentials are used here and
  // nowhere else: they are never stored, never logged, never put in the
  // report, and never sent to the AI layer (see services/auth/authenticate.ts
  // and contextExtraction/extractContext.ts).
  auth?: AuthConfig,
  // Times the render itself. Passed down so the clock starts once a page
  // exists rather than when the request arrived — see withPage.
  budgetMs?: number,
  /* Disables the DNS-rebinding guard below. Set ONLY by the CLI, where the
     operator owns both the machine and the URL — see scanUrlToReport's
     trustPrivateHosts for the full reasoning. Over HTTP this is always
     false, and the guard stands. */
  trustPrivateHosts = false,
  /* Called as each named phase begins, with the phase's internal name.
     The pipeline maps these to the reader-facing milestones the widget
     narrates — see services/progress/milestones.ts. Progress only:
     nothing here may change what the render does. */
  onPhase?: (phase: string) => void
): Promise<RenderResult> {


  return withPage(async (page: Page) => {
    // Started here, not before the call: everything above is waiting for a
    // free scanner, and reporting queue time as render time overstated it by
    // more than the whole budget on a busy service.
    const start = Date.now();
    // One clock for the whole render, shared by every phase that has its own
    // budget. Each of those budgets was sound in isolation and the sum was
    // not: element screenshots may take twelve seconds, the keyboard walk
    // six, the mobile pass its own, and nothing was checking the total
    // against the allowance the whole render has. On a slow machine they add
    // up past it and the scan fails outright with "took too long", which is
    // the worst possible outcome — the findings were all there, only the
    // pictures were slow.
    //
    // With a shared deadline a phase takes the smaller of its own budget and
    // whatever is actually left, so a heavy page loses screenshots instead of
    // losing the report. A margin is held back for the work after the last
    // budgeted phase.
    const renderDeadline = budgetMs ? start + budgetMs - RENDER_TAIL_MARGIN_MS : Infinity;
    const remaining = () => renderDeadline - Date.now();

    const phaseMs: Record<string, number> = {};
    // Times a phase and hands its value straight back, so wrapping a call
    // never changes what the call returns.
    const timed = async <T>(name: string, fn: () => Promise<T>): Promise<T> => {
      const began = Date.now();
      // Announced on entry, not exit: the watcher wants to know what is
      // happening, not what just stopped. A listener that throws must not
      // take the render with it — progress is decoration on the scan.
      try {
        onPhase?.(name);
      } catch {
        /* a broken listener costs nothing but its own event */
      }
      try {
        return await fn();
      } finally {
        phaseMs[name] = (phaseMs[name] ?? 0) + (Date.now() - began);
      }
    };
    if (auth) {
      // Before the target navigation, so the session is live when we arrive.
      // Throws AuthError, which the route surfaces as a clear message. The
      // target url rides along: cookie domains must default to the site
      // being scanned, not to page.url(), which is still about:blank here.
      await authenticate(page, auth, url);
    }
    // assertSafeUrl() (routes/scan.ts) resolves DNS once before this call
    // and rejects private/internal IPs — but that's a check against a
    // separate DNS lookup, and Chromium resolves the hostname again
    // independently when actually navigating. A DNS-rebinding attacker can
    // return a safe public IP on the first lookup (passing the guard) and a
    // private IP on the second (this navigation), a well-known SSRF bypass.
    // We can't prevent the resulting TCP connection — the resolved IP isn't
    // knowable until after it's already made — but we CAN detect it via the
    // actual connection address on every response (main navigation,
    // redirects, subresources) and abort before any page content is
    // extracted or returned, closing off the exfiltration path even though
    // the connection itself briefly happened.
    let rebindingDetected: RebindingDetectedError | null = null;
    const onResponse = async (response: Response) => {
      // This whole body must never throw: it's a fire-and-forget event
      // listener (page.on doesn't await or catch what listeners return), so
      // any uncaught exception here becomes an unhandled promise rejection
      // — which crashes the entire Node process with no way to recover.
      // Previously only response.serverAddr() was guarded; new URL(...) and
      // everything else below was one bad response away from taking down
      // the whole server on any scan.
      try {
        if (rebindingDetected || trustPrivateHosts) return;
        const addr = await response.serverAddr().catch(() => null);
        if (addr && isPrivateOrReservedIp(addr.ipAddress)) {
          rebindingDetected = new RebindingDetectedError(new URL(response.url()).hostname, addr.ipAddress);
        }
      } catch (err) {
        logger.warn({ err }, "SSRF response check failed. Ignoring this response, scan continues");
      }
    };
    page.on("response", onResponse);

    try {
      // "networkidle" is unreliable for real-world sites — persistent
      // background connections (analytics, chat widgets, ad beacons) mean it
      // never fires and the whole scan times out. Wait for "load" instead
      // (always resolves for a reachable page), then optimistically give SPA
      // content a brief extra moment to settle without failing the scan if
      // the page never goes fully idle.
      // Wait for the document, then give subresources a bounded chance to
      // finish — rather than blocking on all of them.
      //
      // "load" does not fire until every image, font, iframe, advert and
      // tracker has settled, and on a news site that is dozens of third-party
      // requests the page itself does not need. Locally the Guardian's load
      // completes in under half a second; from the deployed service the same
      // scan took seventy-nine, and the page was not the slow part — waiting
      // on other people's servers was.
      //
      // "domcontentloaded" returns the same main response, so the status
      // check below is unaffected. The load wait that follows is best-effort:
      // when it expires the scan carries on with the document it has, because
      // a report measured on a fully-built page missing one advert beats no
      // report at all. settleLayout further down then waits for the geometry
      // to stop moving, which is the thing measurement actually depends on.
      const mainResponse = await timed("goto", () =>
        page.goto(url, { waitUntil: "domcontentloaded", timeout: env.RENDER_TIMEOUT_MS })
      );
      await timed("subresources", () =>
        page.waitForLoadState("load", { timeout: SUBRESOURCE_WAIT_MS }).catch(() => {})
      );
      await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
      if (rebindingDetected) throw rebindingDetected;

      // Refuse to scan a bot-block/error page as if it were the real site.
      const status = mainResponse?.status() ?? 0;
      const host = new URL(page.url()).hostname;
      if (status === 403 || status === 429 || status === 503) {
        throw new SiteBlockedError(host, { kind: "refused", status });
      }
      if (status >= 400) {
        throw new PageStatusError(host, status);
      }
      // A crawled page that lands back on the sign-in form has signed the
      // scanner out (its session expired, or the page needs a different
      // account). Scanning the form there would report on the wrong page
      // under the right page's address, so it is refused by name instead.
      if (auth?.kind === "session" && auth.loginPath && sessionWasLost(page.url(), url, auth.loginPath)) {
        const formShowing = (await page.locator('input[type="password"]').count().catch(() => 0)) > 0;
        if (formShowing) {
          throw new AuthError("This page sent the scanner back to the sign-in form, so it was not scanned signed in.");
        }
      }
      const pageTitle = await page.title().catch(() => "");
      if (BLOCK_PAGE_PATTERNS.test(pageTitle)) {
        throw new SiteBlockedError(host, { kind: "challenge", label: pageTitle.slice(0, 60) });
      }

      // The title can look ordinary while the body is a challenge. Only treat
      // it as a block when the page is also nearly empty, so an article about
      // CAPTCHAs stays scannable.
      const bodyText = await page
        .evaluate(() => (document.body?.innerText ?? "").replace(/\s+/g, " ").trim())
        .catch(() => "");
      if (bodyText.length <= CHALLENGE_MAX_TEXT_LENGTH && BLOCK_PAGE_PATTERNS.test(bodyText)) {
        const phrase = bodyText.match(BLOCK_PAGE_PATTERNS)?.[0] ?? "a security check";
        throw new SiteBlockedError(host, { kind: "challenge", label: phrase });
      }

      // Injecting axe is the step most exposed to a page that hasn't finished
      // moving. Plenty of sites navigate again after load — a consent
      // redirect, a locale route, a client-side router settling — and doing
      // that mid-injection destroys the execution context and throws. Measured
      // on bbc.co.uk/news, which lost an entire scan to it and reported only
      // "Couldn't load or scan the page".
      //
      // The page is fine; we were simply early. Wait for it to come to rest
      // and go again. Once, because a page that navigates twice more is not
      // settling and the render timeout should have the last word.
      let axeResult: AxeRunResult;
      const axeBegan = Date.now();
      try {
        onPhase?.("axe");
      } catch {
        /* progress only */
      }
      try {
        await page.addScriptTag({ path: require.resolve("axe-core") });
        axeResult = (await page.evaluate(() =>
          (window as unknown as { axe: { run: () => Promise<unknown> } }).axe.run()
        )) as AxeRunResult;
      } catch (err) {
        if (!/execution context was destroyed|navigation/i.test(String(err))) throw err;
        logger.info("Page navigated while injecting axe. Waiting for it to settle and retrying");
        await page.waitForLoadState("load", { timeout: 15_000 }).catch(() => {});
        await page.waitForTimeout(800);
        await page.addScriptTag({ path: require.resolve("axe-core") });
        axeResult = (await page.evaluate(() =>
          (window as unknown as { axe: { run: () => Promise<unknown> } }).axe.run()
        )) as AxeRunResult;
      }
      phaseMs.axe = Date.now() - axeBegan;
      const axe = axeResult;

      // Text axe could not settle because it sits on a picture, a gradient
      // or another element, measured from the pixels behind its letters
      // (services/contrast/pixelContrast.ts). A node settled either way
      // leaves axe's undecided list here, so the undecided count, the
      // conformance row and the report all agree; a failure becomes a
      // finding in the pipeline. Bounded to eight seconds and never fatal.
      let pixelContrast: PixelContrastResult[] | undefined;
      const undecidedContrast = axe.incomplete?.find((r) => r.id === "color-contrast");
      // The dark and phone runs kept their failures and dropped what axe could
      // not decide there, so 1.4.3 read clean over text nobody had measured in
      // that palette. Text the main run already left open is not counted
      // twice: the pixel pass above has its answer, or the row is open anyway.
      const openInMainRun = new Set((undecidedContrast?.nodes ?? []).map((n) => axeTargetToSelector(n.target)));
      let contrastOpenElsewhere = false;
      const noteUndecidedContrast = (run: AxeRunResult) => {
        contrastOpenElsewhere ||= (run.incomplete ?? []).some(
          (r) => r.id === "color-contrast" && r.nodes.some((n) => !openInMainRun.has(axeTargetToSelector(n.target)))
        );
      };
      if (undecidedContrast && undecidedContrast.nodes.length > 0 && remaining() > 15_000) {
        pixelContrast = await timed("pixelContrast", () =>
          measureUndecidedContrast(
            page,
            undecidedContrast.nodes.map((n) => ({ selector: axeTargetToSelector(n.target), html: n.html })),
            Date.now() + Math.min(8000, remaining() - 10_000)
          )
        ).catch(() => undefined);
        // The shots scroll each element into view; later probes start from the top.
        await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
        const settled = new Set((pixelContrast ?? []).filter((r) => r.verdict !== "mixed").map((r) => r.selector));
        if (settled.size > 0) {
          undecidedContrast.nodes = undecidedContrast.nodes.filter((n) => !settled.has(axeTargetToSelector(n.target)));
        }
      }

      // Supplementary context for the AI layer, not something the report
      // depends on — so it must never be able to fail a scan. It normally
      // costs tens of milliseconds, but on a heavy page on a loaded container
      // it hit Playwright's 30s default and took the whole scan of moma.org
      // down with it. Short budget, and an empty snapshot on failure.
      const ariaSnapshot = await timed("ariaSnapshot", () =>
        page.locator("body").ariaSnapshot({ timeout: 8_000 }).catch(() => "")
      );
      const domSignals = await timed("domSignals", () =>
        page.evaluate<DomSignals>(toBrowserScript(extractDomSignalsInPage, {
            overlayMarkerSelectors: OVERLAY_MARKER_SELECTORS,
            skipLinkPattern: SKIP_LINK_PATTERN,
          }))
      );
      const typographyBlocks = await timed("typography", () =>
        page
          .evaluate<TypographyBlock[]>(toBrowserScript(collectTypographyBlocksInPage))
          .catch(() => [] as TypographyBlock[])
      );
      // Control boundaries for 1.4.11, read in the same desktop state.
      // undefined on failure, never [] — an empty list must mean "measured,
      // nothing bordered", not "the probe died".
      const controlBoundaries = await timed("controlBoundaries", () =>
        page
          .evaluate<ControlBoundaries>(toBrowserScript(collectControlBoundariesInPage))
          .catch(() => undefined)
      );
      // For the manual checks only. Read-only passes with their own time
      // limits; one that fails costs its check and nothing else.
      const [structure, languageBlocks, captchas] = await timed("manualSignals", async () => [
        await page.evaluate<StructureSignals>(toBrowserScript(collectStructureInPage)).catch(() => undefined),
        await page.evaluate<LanguageBlock[]>(toBrowserScript(collectLanguageBlocksInPage)).catch(() => undefined),
        await page.evaluate<CaptchaSignal[]>(toBrowserScript(collectCaptchasInPage)).catch(() => undefined),
      ] as const);
      // Collected while the page is in its initial desktop state, before the
      // keyboard walk-through and mobile pass mutate it — consent banners and
      // opt-in forms are exactly what those later passes disturb.
      const darkPatternSignals = await timed("darkPatterns", () =>
        collectDarkPatternsAcrossFrames(page)
      );

      // axe injected into the page never sees inside an iframe — and on a
      // large share of European sites the iframe is where the consent
      // banner's own controls live, rendered there by Sourcepoint, OneTrust
      // or Didomi. An unlabeled toggle inside that frame is exactly the kind
      // of fault this product is sold on catching, and it was invisible to
      // every deterministic rule. The whole frame tree is deliberately NOT
      // scanned — ad frames would flood the report with third-party noise
      // the owner cannot fix — only the one frame we already identified as
      // holding the consent banner.
      const frameSelectors: Record<string, string> = {};
      if (darkPatternSignals.consentBanner?.frameUrl) {
        await timed("axeConsentFrame", async () => {
          try {
            const frameUrl = darkPatternSignals.consentBanner!.frameUrl!;
            const wantOrigin = originOf(frameUrl);
            // Never the main frame, and exact URL beats origin: every file://
            // document has the literal origin "null", so an origin match on a
            // fixture would select the host page and audit it twice.
            const frame = page
              .frames()
              .find((f) => f !== page.mainFrame() && (f.url() === frameUrl || originOf(f.url()) === wantOrigin));
            if (!frame) return;
            await frame.addScriptTag({ path: require.resolve("axe-core") });
            const frameAxe = (await frame.evaluate(() =>
              (window as unknown as { axe: { run: () => Promise<unknown> } }).axe.run()
            )) as AxeRunResult;
            for (const violation of frameAxe.violations) {
              // Cap per rule: one consent dialog can hold forty toggle rows,
              // and the report shows one card per rule anyway.
              violation.nodes = violation.nodes.slice(0, 8);
              for (const node of violation.nodes) {
                frameSelectors[axeTargetToSelector(node.target)] = wantOrigin;
              }
              axe.violations.push(violation);
            }
          } catch {
            // A slow or detached frame costs the frame audit, never the scan.
          }
        });
      }
      // Reading-order walk of the accessibility tree, collected in the same
      // pristine desktop state. Best-effort: an empty script just hides the
      // preview rather than costing the report.
      let screenReaderFailed = false;
      const screenReaderNames = await timed("screenReader", () =>
        page
          .evaluate<ScreenReaderScript>(toBrowserScript(collectScreenReaderScriptInPage))
          .catch(() => {
            // Declared in incompleteChecks: the walk is the only source of
            // the screen-reader name findings, so an empty one is not a pass.
            screenReaderFailed = true;
            return { lines: [], truncated: false } as ScreenReaderScript;
          })
      );
      const screenReaderScript = condenseScreenReaderScript(screenReaderNames);
      // Wait for the layout to stop moving before photographing it.
      //
      // Found on usbank.com, whose hero is a JS-driven carousel: the preview
      // came back with the headline panel squeezed to about 90px, one word per
      // line, and a login card overlapping the photo — a frame that exists for
      // a fraction of a second while a slide expands. It reads as "your site
      // is broken", and it is also the AI review's only view of the page, so
      // it invites the model to report overlapping text no visitor ever sees.
      //
      // Playwright's animations:"disabled" does not help here (verified): it
      // handles CSS animations, transitions and Web Animations, and this
      // carousel moves elements from JavaScript. Sampling geometry catches it
      // regardless of what drives it. A carousel that rotates forever never
      // settles, but it dwells on each slide far longer than it spends moving
      // between them, so two matching samples land on a settled slide.
      await timed("settleLayout", () => settleLayout(page));

      // Web fonts change line heights and wrapping, so a shot taken before
      // they land shows a layout no visitor ever sees.
      await page
        .evaluate(() => (document as unknown as { fonts?: { ready: Promise<unknown> } }).fonts?.ready)
        .catch(() => {});

      // animations: "disabled" is doing real work here, not tidying up. A
      // rotating hero carousel never settles, so without it this shot lands
      // mid-transition: a slide half in frame, buttons overlapping text,
      // headlines squeezed into a column that exists for one twentieth of a
      // second. Measured on usbank.com, which renders as a mangled page.
      //
      // That matters twice over. This image is the report's preview, so a
      // broken frame reads as "your site is broken" — and it is also the AI
      // review's only view of the page, so a mid-transition capture invites
      // the model to report overlapping text that no visitor will ever see.
      // Playwright fast-forwards finite animations to their end state and
      // resets infinite ones, giving the layout a visitor actually gets.
      // Fonts still loading render as invisible or fallback text, and this
      // image is both the report's preview and the AI review's only view of
      // the page. Bounded: a page that never settles its fonts costs two
      // seconds here, not the scan.
      await Promise.race([
        page.evaluate(() => document.fonts?.ready).catch(() => {}),
        new Promise((r) => setTimeout(r, 2_000)),
      ]);
      const screenshotBuffer = await timed("viewportShot", () =>
        page.screenshot({
          type: "jpeg",
          quality: 70,
          animations: "disabled",
        })
      );

      // The same view again for the person reading the report, sharp. The one
      // above stays as it is: it goes to the AI review, which is charged by
      // the pixel.
      const previewShot = await timed("previewShot", () => shootView(page));

      // Runs after the above-the-fold screenshot (which should show the page
      // exactly as a visitor sees it) but before anything used for
      // thumbnail cropping, so bounding boxes and the full-page capture
      // below both reflect the same, fully-unclipped layout.
      await page.evaluate(toBrowserScript(neutralizeScrollClippingInPage)).catch(() => {});

      const candidateSelectors = collectCandidateSelectors(axe, domSignals, typographyBlocks);
      const boundingBoxes = await page.evaluate<Record<string, BoundingBox | null>>(
        toBrowserScript(collectBoundingBoxesInPage, candidateSelectors)
      );

      // Full-page capture used only for server-side thumbnail cropping (see
      // cropThumbnail.ts) — best-effort: some very long/complex pages can
      // fail or time out on a full-page screenshot, and that should degrade
      // to "no thumbnails" rather than failing the whole scan.
      const fullPageScreenshot = await timed("fullPageShot", () =>
        page
          .screenshot({ type: "jpeg", quality: 60, fullPage: true, timeout: 10_000, animations: "disabled" })
          .catch(() => null)
      );

      // The page BEHIND the consent banner. When a consent layer covers the
      // page, "your page as visitors see it" is a wall — the vision
      // simulator and the preview want the page itself too. Hide the layer,
      // any full-viewport textless scrim, and any iframe from the consent
      // frame's origin for one frame, capture, restore. Style-only and
      // reverted in a finally: nothing is clicked, no consent is given, and
      // every later pass sees the original state.
      let behindConsentShot: Buffer | null = null;
      if (darkPatternSignals.consentBanner) {
        await timed("behindConsentShot", async () => {
          const banner = darkPatternSignals.consentBanner!;
          try {
            /* Dev-only shim, and the reason this feature shipped broken.
               The function below is the one in-page probe with named inner
               helpers, and esbuild's keepNames rewrites those as
               `__name(fn, "fn")`. tsx compiles with keepNames on, so under
               `npm run dev` every call threw "__name is not defined" in the
               page context and the whole pass was lost — silently, until the
               catch below started reporting. Compiled builds (tsc, which is
               what production runs) never had it.
               Passed as a STRING so no bundler can transform it, and written
               so it defines nothing where the helper already exists. */
            await page.evaluate(
              "window.__name = window.__name || function (f) { return f; };"
            );
            await page.evaluate(
              ({ sel, frameOrigin }) => {
                const style = document.createElement("style");
                style.id = "__a11y_behind_consent";
                const rules: string[] = [
                  "[data-a11y-behind-consent] { display: none !important; }",
                  "[data-a11y-behind-consent-unblur] { filter: none !important; backdrop-filter: none !important; }",
                ];
                // Mark the ONE element the selector resolves to — never inject
                // the selector as a CSS rule. cssPath only stops climbing when
                // it meets an id, so a banner buried in anonymous divs yields
                // something like "div > div > div > div > div > div", which is
                // a perfectly good path to one element and a catastrophic
                // stylesheet: on dr.dk it matches 1143 of them. As a rule it
                // blanked the entire article grid and left only the header,
                // which is shallower than the chain — the preview came back
                // showing an empty page and the feature looked broken.
                // querySelector takes the first match, so the banner still
                // goes; nothing else does.
                let bannerEl: Element | null = null;
                if (sel) {
                  // A path built from a live DOM can still be invalid CSS by
                  // the time it is used. It used to throw here and take the
                  // whole pass with it, silently — no preview, no reason.
                  try {
                    bannerEl = document.querySelector(sel);
                  } catch {
                    bannerEl = null;
                  }
                }
                if (bannerEl) bannerEl.setAttribute("data-a11y-behind-consent", "");
                const bannerTextLen = bannerEl ? (bannerEl.textContent ?? "").trim().length : 0;
                // The wall's own wrappers: the innermost-wins detection picks
                // the card, but pay-or-consent walls wrap it in a fixed
                // viewport-covering scrim that carries the dim — corriere's
                // preview came back banner-free but darkened. Every fixed or
                // absolute viewport-covering ANCESTOR of the banner is part
                // of the wall.
                for (let a = bannerEl?.parentElement ?? null; a && a !== document.body; a = a.parentElement) {
                  const cs = getComputedStyle(a);
                  const r = a.getBoundingClientRect();
                  const cover = (r.width * r.height) / (innerWidth * innerHeight);
                  if ((cs.position === "fixed" || cs.position === "absolute") && cover > 0.85) {
                    a.setAttribute("data-a11y-behind-consent", "");
                  }
                }
                for (const el of Array.from(document.querySelectorAll("div, iframe"))) {
                  const cs = getComputedStyle(el);
                  if (cs.display === "none" || cs.position !== "fixed") continue;
                  const r = el.getBoundingClientRect();
                  const cover = (r.width * r.height) / (innerWidth * innerHeight);
                  const isFrame = el.tagName === "IFRAME";
                  // A scrim's own text is near nothing — but a wrapper that
                  // CONTAINS the banner aggregates the banner's essay into
                  // textContent, which is how corriere's dim survived the
                  // first version of this pass. Judge the candidate on its
                  // text minus the banner's.
                  const ownTextLen =
                    (el.textContent ?? "").trim().length -
                    (bannerEl && el.contains(bannerEl) ? bannerTextLen : 0);
                  const textless = !isFrame && ownTextLen < 40;
                  const consentFrame =
                    isFrame && !!frameOrigin && (el as HTMLIFrameElement).src.startsWith(frameOrigin);
                  if ((cover > 0.85 && textless) || consentFrame) {
                    el.setAttribute("data-a11y-behind-consent", "");
                  }
                }
                // Consent walls that blur the page do it with a filter on the
                // content itself, not a scrim — corriere's preview came back
                // wall-free but fuzzy. Clear blur filters near the top of the
                // tree; three levels is where content wrappers live.
                const unblur = (node: Element, depth: number): void => {
                  if (depth > 3) return;
                  for (const child of Array.from(node.children)) {
                    const ccs = getComputedStyle(child);
                    if (
                      (ccs.filter && ccs.filter.includes("blur(")) ||
                      (ccs.backdropFilter && ccs.backdropFilter.includes("blur("))
                    ) {
                      child.setAttribute("data-a11y-behind-consent-unblur", "");
                    }
                    unblur(child, depth + 1);
                  }
                };
                unblur(document.body, 0);
                style.textContent = rules.join("\n");
                document.head.appendChild(style);
              },
              {
                sel: banner.frameUrl ? null : banner.selector,
                frameOrigin: banner.frameUrl ? new URL(banner.frameUrl).origin : null,
              }
            );
            await page.waitForTimeout(120);
            behindConsentShot = await shootView(page);
          } catch (err) {
            // Best-effort: no behind-banner shot beats a failed scan. But it
            // stays best-effort out loud — this swallowed every failure in
            // silence, so a preview that never appeared looked identical to a
            // site that has no banner, and the reason was unrecoverable.
            logger.warn(
              { err, selector: banner.selector, frameUrl: banner.frameUrl },
              "behind-consent preview failed"
            );
          } finally {
            await page
              .evaluate(() => {
                document.getElementById("__a11y_behind_consent")?.remove();
                document
                  .querySelectorAll("[data-a11y-behind-consent]")
                  .forEach((e) => e.removeAttribute("data-a11y-behind-consent"));
                document
                  .querySelectorAll("[data-a11y-behind-consent-unblur]")
                  .forEach((e) => e.removeAttribute("data-a11y-behind-consent-unblur"));
              })
              .catch(() => {});
          }
        });
      }

      // Element-specific selectors from the deterministic non-axe layers, so
      // their findings get the same reliable precise capture as axe findings.
      // This precise path scrolls each element into view before shooting, so
      // it works even on sites whose scroll architecture defeats the full-page
      // crop (e.g. a footer form on a smooth-scroll page). Re-running these
      // pure evaluators here is cheap; page-level selectors ("body"/"html",
      // e.g. typeface-count or markup) are dropped since there's no single
      // element to picture. Mobile findings are excluded — their signals are
      // measured later, and their selectors are captured against the phone
      // viewport, not this one.
      const deterministicSelectors = [
        ...evaluateTypography(typographyBlocks),
        ...evaluateMotion(domSignals.animatedElements, domSignals.respectsReducedMotion, new Set()),
        ...evaluateComponents(domSignals),
        ...evaluateDialogs(domSignals.dialogs, []),
        ...evaluateDarkPatterns(darkPatternSignals),
      ]
        .map((f) => f.selector)
        .filter((s) => s && s !== "body" && s !== "html");

      // Precise per-element thumbnails — captured after the screenshots
      // because each one scrolls the page. Best-effort as a whole: if this
      // throws for any reason, fall back to full-page crops rather than
      // failing.
      const elementScreenshots = await timed("elementShots", () =>
        captureElementScreenshots(page, renderDeadline, axe, deterministicSelectors).catch(
          (): Record<string, Shot> => ({})
        )
      );

      // Real keyboard walk-through — after the screenshots, because Tab
      // presses scroll the page and flip elements into their :focus styles.
      await page.evaluate(REMEMBER_FIELDS).catch(() => {});
      const keyboardNav = await timed("keyboard", () =>
        captureKeyboardNavigation(page, renderDeadline, domSignals.dialogs.map((d) => d.selector).filter(Boolean))
      );
      const formsGone = await page.evaluate<InputChangeResult[]>(FIELDS_GONE).catch((): InputChangeResult[] => []);
      // Fields the finished walk never came to. Not read after a walk that was
      // cut short: the field may simply have been further on.
      let unreachableFields: UnreachableField[] | undefined;
      if (!keyboardNav.failed && !keyboardNav.truncated) {
        const reached = new Set(keyboardNav.stops.map((stop) => stop.selector));
        unreachableFields = await page
          .evaluate<UnreachableField[]>(FIND_UNREACHABLE_FIELDS)
          .then((fields) => fields.filter((f) => !reached.has(f.selector)))
          .catch(() => undefined);
      }

      // Where Tab goes while a consent banner is up. Eight presses from the
      // top of the document, each checked for landing inside the banner —
      // enough to tell "focus never reaches the layer" from "focus cycles
      // inside it". Sits here with the other keyboard pass for the same
      // reason it does: Tab disturbs scroll and :focus styles, so it must
      // follow every screenshot. Main-frame banners only — a cross-origin
      // consent iframe cannot be probed from the host page.
      if (darkPatternSignals.consentBanner && !darkPatternSignals.consentBanner.frameUrl && darkPatternSignals.consentA11y) {
        await timed("consentTabProbe", async () => {
          try {
            const sel = darkPatternSignals.consentBanner!.selector;
            await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
            const SAMPLE = 8;
            let inBanner = 0;
            for (let i = 0; i < SAMPLE; i++) {
              await page.keyboard.press("Tab");
              const inside = await page.evaluate((s) => {
                const root = document.querySelector(s);
                return !!root && !!document.activeElement && root.contains(document.activeElement);
              }, sel);
              if (inside) inBanner++;
            }
            darkPatternSignals.consentA11y!.tabsSampled = SAMPLE;
            darkPatternSignals.consentA11y!.tabsInBanner = inBanner;
            await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
          } catch {
            // best-effort: a failed probe leaves the tab fields unset, and
            // the evaluator treats unset as unmeasured rather than as zero.
          }
        });
      }

      // Contrast in the page's own dark theme. The main axe run measures one
      // state of one palette; a site whose dark tokens were never checked
      // ships white-on-white to every dark-mode visitor and this scan said
      // nothing. Gated on the page actually having a dark palette — body
      // colours that do not move under emulation mean no dark styles, and
      // re-running axe would only duplicate the light findings.
      let darkContrast: AxeRunResult["violations"] | undefined;
      let darkContrastFailed = false;
      await timed("darkContrast", async () => {
        const look = () =>
          page.evaluate(() => {
            const cs = getComputedStyle(document.body);
            return `${cs.backgroundColor}|${cs.color}`;
          });
        const lightLook = await look();
        await page.emulateMedia({ colorScheme: "dark" });
        await page.waitForTimeout(200);
        try {
          if ((await look()) !== lightLook) {
            const run = (await page.evaluate(() =>
              (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<unknown> } }).axe.run(
                document,
                { runOnly: { type: "rule", values: ["color-contrast"] } }
              )
            )) as AxeRunResult;
            darkContrast = run.violations;
            noteUndecidedContrast(run);
          } else {
            // Measured: the page has no dark palette. An empty list, so a
            // died pass (undefined) stays distinguishable and disclosable.
            darkContrast = [];
          }
        } finally {
          // null resets the emulation to the context default; every probe
          // after this one measures the light page again.
          await page.emulateMedia({ colorScheme: null });
          await page.waitForTimeout(150);
        }
      }).catch(() => {
        darkContrastFailed = true;
      });

      // The activation pass: 4.1.2's dynamic half, measured for the first
      // time. Everything before this observes; nothing ever pressed Enter on
      // a control, so an aria-expanded that never flips — the announced
      // state lying about the visible one — was unreachable by construction.
      //
      // The scope is drawn by the same principle analyzeInteraction states
      // for a stranger's live site: never take an action that could submit,
      // order, or navigate. So: <summary> (a native disclosure the browser
      // toggles itself) and buttons carrying BOTH aria-expanded and
      // aria-controls (the disclosure contract), never inside a form (Enter
      // submits forms), capped at five, each restored by a second press. A
      // URL watcher aborts the pass and goes back if a control navigates
      // after all — the page must be the same page for every probe after
      // this one.
      const activation = await timed("activation", () =>
        probeDisclosureActivation(page, renderDeadline).catch(() => undefined)
      );
      // Going back after a control navigated lands on a new document: the
      // axe script injected above is not in it, and it is still loading
      // when the next probe starts. Measured on bundesregierung.de: the
      // text-resize pass failed in 8ms, the phone-width contrast run in
      // 2ms (no window.axe), and the report marked three checks unfinished
      // on a page that was there the whole time. Let it load, put axe back.
      if (activation?.navigated) {
        await page.waitForLoadState("load", { timeout: 10_000 }).catch(() => {});
        await page.addScriptTag({ path: require.resolve("axe-core") }).catch((err) => {
          logger.warn({ err }, "Could not re-inject axe after the activation probe went back");
        });
      }

      // Menus, accordions and tabs, opened one at a time and axe run on the
      // panel alone, then put back (services/interaction/openAndMeasure.ts).
      // After the activation pass, which presses the same kind of control
      // and restores it, and before anything measures the page as loaded
      // again. Its own budget; never fatal.
      let openedPanels: OpenedPanel[] | undefined;
      if (remaining() > 12_000) {
        openedPanels = (await timed("openPanels", () =>
          openAndMeasure(page, Math.min(6000, remaining() - 8000), "panels")
        ).catch(() => undefined)) as OpenedPanel[] | undefined;
      }

      // Visual-versus-source order. Geometry only, so it changes nothing and
      // has to run at desktop width, before the mobile pass reflows the page.
      //
      // Both are skipped when the render has already overrun. They are worth
      // roughly twenty milliseconds between them on the pages measured, so
      // this will almost never trigger — but a report that arrives without a
      // reading-order check beats one that does not arrive.
      const readingOrder =
        remaining() > 0 ? await collectReadingOrder(page) : { reorderedRows: [], failed: true };
      const readability =
        remaining() > 0 ? await collectReadability(page) : { text: "", lang: "", failed: true };

      // Text-resize passes — done at desktop width, before the viewport is
      // changed for the mobile pass below.
      const textResizeSignals = await timed("textResize", () => collectTextResizeSignals(page));

      // The vertical half of 1.4.10: a window 256 CSS px tall, which is a
      // 1280 x 1024 screen at 400%. At desktop width, before the mobile pass
      // changes the viewport, and put back to 1280 x 900 afterwards so the
      // phase is invisible to everything that follows. Its own catch: a
      // failure here costs this check, never the scan.
      let reflowHeight: ReflowHeightSignals | undefined;
      if (remaining() > 3000) {
        await timed("reflowHeight", async () => {
          await page.setViewportSize({ width: 1280, height: REFLOW_HEIGHT });
          await page.waitForTimeout(300);
          reflowHeight = await page.evaluate<ReflowHeightSignals>(toBrowserScript(collectReflowHeightInPage));
        })
          .catch(() => {})
          .finally(() => page.setViewportSize({ width: 1280, height: 900 }).catch(() => {}));
        await page.waitForTimeout(200);
      }

      // Mobile pass — resize to a phone width, let the layout reflow, and
      // measure mobile-only problems (sideways scrolling, tiny tap targets).
      // Done last: it changes the viewport, invalidating everything above.
      // Best-effort — a failure just means no mobile findings.
      let mobileSignals: MobileSignals = {
        viewportWidth: 390,
        documentScrollWidth: 0,
        overflowingElements: [],
        crowdedPairs: [],
        stickyCoverage: { totalPx: 0, viewportHeight: 844, elements: [] },
        smallTapTargets: [],
      };
      // Thumbnails for mobile findings, captured at phone width (see
      // captureMobileElementScreenshots). Merged over the desktop captures so
      // a mobile-only element is pictured as it actually renders on a phone.
      let mobileFailed = false;
      let mobileContrast: AxeRunResult["violations"] | undefined;
      let mobileContrastFailed = false;
      let mobileElementScreenshots: Record<string, Shot> = {};
      let mobileSelectors: string[] = [];
      let phoneShot: Buffer | null = null;
      try {
        await timed("mobileSwitch", async () => {
          await page.setViewportSize({ width: 390, height: 844 });
          // A resized desktop browser is not a phone. mobile:true and touch
          // emulation are what flip `pointer: coarse` and `hover: none`
          // media queries — the difference between the layout a phone
          // renders and the one a narrow desktop window does. Done over CDP
          // on the live page: Playwright fixes isMobile at context creation,
          // and a fresh context would mean a second full page load inside a
          // scan that promises about fifteen seconds. The user agent stays
          // truthful and unchanged — the server already answered it, and
          // swapping it mid-page would misrepresent what was actually
          // served. deviceScaleFactor stays 1: DPR 2 doubles screenshot
          // memory, and this service has hit its memory ceiling before.
          const cdp = await page.context().newCDPSession(page);
          await cdp.send("Emulation.setDeviceMetricsOverride", {
            mobile: true,
            width: 390,
            height: 844,
            deviceScaleFactor: 1,
            screenOrientation: { type: "portraitPrimary", angle: 0 },
          });
          await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
          await page.waitForTimeout(400); // let CSS media queries / reflow settle
        });
        // The document can have been replaced by this point, by a control the
        // earlier probes pressed or by the page itself, and the new one has
        // no axe in it. Seen once on en.wikipedia.org (18 December 2026):
        // the phone signals came back in 3ms, the phone-width contrast run
        // failed with no window.axe, and twelve findings a second scan of
        // the same page made were missing. Which step replaced the document
        // was not reproduced (the phone switch alone does not), so this
        // checks for the symptom whatever the cause: let the page load, put
        // axe back, then measure.
        const axeStillThere = await page
          .evaluate(() => typeof (window as unknown as { axe?: { run?: unknown } }).axe?.run === "function")
          .catch(() => false);
        if (!axeStillThere) {
          await timed("mobileReload", async () => {
            await page.waitForLoadState("load", { timeout: 8_000 }).catch(() => {});
            await page.addScriptTag({ path: require.resolve("axe-core") }).catch((err) => {
              logger.warn({ err }, "Could not re-inject axe before the phone-width pass");
            });
            await page.waitForTimeout(400);
          });
        }
        mobileSignals =await timed("mobile", () =>
          page.evaluate<MobileSignals>(toBrowserScript(collectMobileSignalsInPage))
        );

        // The 1.4.10 measurement, at the width the criterion is defined at.
        // 390 is a typical phone; 320 is the conformance line, and measuring
        // at 390 alone meant the reflow claim was made at the wrong width.
        await timed("reflow320", async () => {
          await page.setViewportSize({ width: 320, height: 844 });
          await page.waitForTimeout(300);
          mobileSignals.reflow320 = await page.evaluate(toBrowserScript(collectReflow320InPage));
          await page.setViewportSize({ width: 390, height: 844 });
          await page.waitForTimeout(200);
        }).catch(() => {});

        // The experimental axe rule for 1.3.4, run explicitly because it is
        // off by default. Experimental rules cry wolf, so its results go to
        // the undecided channel for a person to judge rather than into the
        // findings as confident claims.
        //
        // label-content-name-mismatch (2.5.3) used to run here beside it, for
        // the same reason. axe-core 4.14.0 (5 Oct 2026) took it out of
        // experimental and turned it on by default, after rewriting it to
        // compare the visible label with the name word by word. The main run
        // above now returns it as a violation like any other rule, so asking
        // for it again here would file the same control twice: once as a
        // finding and once as an open question.
        await timed("orientationLock", async () => {
          const lock = (await page.evaluate(() =>
            (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<unknown> } }).axe.run(
              document,
              { runOnly: { type: "rule", values: ["css-orientation-lock"] } }
            )
          )) as AxeRunResult;
          for (const v of lock.violations) {
            if (v.nodes.length > 0) (axe.incomplete ?? (axe.incomplete = [])).push(v);
          }
        }).catch(() => {});

        // Contrast at phone width. Media queries swap palettes and grounds at
        // breakpoints, and the desktop-only run never saw them.
        await timed("mobileContrast", async () => {
          const run = (await page.evaluate(() =>
            (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<unknown> } }).axe.run(
              document,
              { runOnly: { type: "rule", values: ["color-contrast"] } }
            )
          )) as AxeRunResult;
          mobileContrast = run.violations;
          noteUndecidedContrast(run);
        }).catch((err) => {
          // Logged like the mobile pass above it: a check marked unfinished
          // with its reason swallowed cannot be fixed.
          logger.warn({ err }, "Phone-width contrast run failed. Reporting without it");
          mobileContrastFailed = true;
        });
        // Breakout (overflow) elements first — they're large regions that crop
        // into a useful picture on their own.
        //
        // Tap targets follow, and they used to be skipped entirely: a 30px
        // transparent icon shot on its own is a smudge of whatever sits behind
        // it. Capturing it with its neighbours in frame changes that — you see
        // the control and how little room it has, which is the whole finding.
        // Capped well below the overflow list because a phone layout can flag
        // dozens of them and they're the less important half.
        mobileSelectors = [
          // The first few of every kind, then the rest: each kind is its own
          // finding, and one long list used to spend the budget before the
          // crowded pairs, whose findings then had no picture.
          ...mobileSignals.overflowingElements.slice(0, 4).map((o) => o.selector),
          ...mobileSignals.crowdedPairs.slice(0, 4).map((c) => c.selector),
          ...mobileSignals.smallTapTargets.slice(0, 4).map((t) => t.selector),
          ...mobileSignals.stickyCoverage.elements.slice(0, 1).map((e) => e.selector),
          ...mobileSignals.overflowingElements.slice(4).map((o) => o.selector),
          ...(mobileSignals.reflow320?.overflowingElements.map((o) => o.selector) ?? []),
          ...(mobileSignals.reflow320?.clippedText?.map((c) => c.selector) ?? []),
          ...mobileSignals.smallTapTargets.slice(4, 8).map((t) => t.selector),
        ].filter((s) => s && s !== "body" && s !== "html");
        phoneShot = await timed("mobileShots", async () => {
          await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" })).catch(() => {});
          return shootView(page);
        });
        if (mobileSelectors.length > 0) {
          mobileElementScreenshots = await timed("mobileShots", () =>
            captureMobileElementScreenshots(page, renderDeadline, mobileSelectors)
          );
        }
      } catch (err) {
        logger.warn({ err }, "Mobile pass failed. Reporting without mobile findings");
        mobileFailed = true;
      }

      // A mobile finding must never borrow the desktop capture of its selector
      // (that's exactly the wrong-layout image this pass exists to avoid): drop
      // any desktop entry for a mobile selector, then layer on the mobile shots
      // that actually succeeded. Result: mobile findings show a phone-layout
      // thumbnail or none at all.
      const mergedElementScreenshots = { ...elementScreenshots };
      for (const s of mobileSelectors) delete mergedElementScreenshots[s];
      Object.assign(mergedElementScreenshots, mobileElementScreenshots);

      // Escape / focus behaviour of any modal that was open on arrival.
      // Deliberately the very last thing done to the page: it is the only
      // step that sets out to change what is on screen, so nothing measured
      // above can be disturbed by it. The viewport goes back to desktop
      // first, so the dialog is driven at the size everything else saw.
      // How the page answers two user preferences. Non-destructive — it
      // switches media features and reads back, changing no DOM — so it goes
      // before the dialog probe, which does change things.
      // Failed until the probe says otherwise: a budget skip or a throw
      // before it ran used to leave an empty result that read as measured.
      let userPreferences: UserPreferenceSignals = {
        motionIgnoringPreference: [],
        iconLostInForcedColors: [],
        failed: true,
      };

      let dialogKeyboard: DialogKeyboardResult[] = [];
      let dialogProbeRan = false;
      try {
        // These two are the tail the margin was reserved for: about a second
        // of deliberate waiting between them, for switching media features
        // and for a dialog's closing animation. If the render is already over
        // its allowance, hand back what exists rather than spending more.
        if (remaining() > -RENDER_TAIL_MARGIN_MS / 2) {
          // Undo the phone emulation along with the phone viewport, so the
          // preference probes and dialog probe below run in the same desktop
          // conditions everything before the mobile pass measured.
          try {
            const cdp = await page.context().newCDPSession(page);
            await cdp.send("Emulation.clearDeviceMetricsOverride");
            await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
          } catch {
            // Emulation cleanup is best-effort; the resize below still runs.
          }
          await page.setViewportSize({ width: 1280, height: 900 });
          await page.waitForTimeout(300);
          userPreferences = await timed("prefsProbe", () =>
            probeUserPreferences(page, domSignals.animatedElements)
          );
          dialogKeyboard = await timed("dialogProbe", () => probeDialogKeyboard(
            page,
            domSignals.dialogs.filter((d) => d.selector)
          ));
          dialogProbeRan = true;
        }
      } catch (err) {
        logger.warn({ err }, "Dialog keyboard probe failed. Reporting without it");
      }

      // Dialogs built on demand: opened from their controls, named, closed,
      // and focus followed. After the arrival probe (the consent banner is
      // dealt with by then) and before the form test, with its own cap.
      let dialogOpeners: DialogOpenerResult[] | undefined;
      const arrivalStillOpen = dialogKeyboard.some((r) => !r.closedByEscape && !r.keyboardExit);
      if (dialogProbeRan && !arrivalStillOpen && remaining() > 7000) {
        dialogOpeners = await timed("dialogOpeners", () =>
          probeDialogOpeners(page, Math.min(9000, remaining() - 5000))
        ).catch(() => undefined);
      }

      // What opens on hover or focus, and whether Escape closes it (1.4.13).
      // Late because it moves the pointer over the page, before the form test
      // because that one leaves errors behind. A failed pass costs nothing in
      // the table: 1.4.13 reads "needs a person" unless a failure was seen.
      let hoverContent: HoverContentResult[] | undefined;
      if (dialogProbeRan && !arrivalStillOpen && remaining() > 8000) {
        hoverContent = await timed("hoverContent", () =>
          probeHoverContent(page, Math.min(9000, remaining() - 4000))
        ).catch(() => undefined);
      }

      // The form test, last of all: it submits each form empty with every
      // network request aborted, so nothing reaches the site, and it leaves
      // error messages on the page that no probe above should have seen.
      // Text colours that arrive with :hover and :focus (1.4.3).
      let stateContrast: StateContrastResult[] | undefined;
      if (dialogProbeRan && !arrivalStillOpen && remaining() > 7000) {
        stateContrast = await timed("stateContrast", () =>
          probeStateContrast(page, Math.min(5000, remaining() - 5000))
        ).catch(() => undefined);
      }

      let formErrors: FormErrorProbe[] | undefined;
      const formsToSubmit = domSignals.forms.some((f) => f.fields.some((field) => field.required));
      if (remaining() > 3000) {
        formErrors = (await timed("formErrors", () =>
          openAndMeasure(page, Math.min(4000, remaining() - 1500), "forms")
        ).catch(() => undefined)) as FormErrorProbe[] | undefined;
      }

      // Fields that change the page round the person using them (3.2.2). After
      // the form test, because one that does it leaves another page behind.
      let inputChange: InputChangeResult[] | undefined = formsGone.length ? formsGone : undefined;
      if (dialogProbeRan && !arrivalStillOpen && remaining() > 3000) {
        inputChange = await timed("inputChange", () =>
          probeInputChange(page, Math.min(5000, remaining() - 1500))
        ).then((found) => [...formsGone, ...found], () => inputChange);
      }

      // Final check — a late subresource (lazy-loaded image, polling XHR)
      // could have triggered a rebind after the initial navigation settled.
      if (rebindingDetected) throw rebindingDetected;

      const unfinished: Record<IncompleteCheck, boolean> = {
        "keyboard navigation": Boolean(keyboardNav.failed || keyboardNav.truncated),
        "mouse-only controls": Boolean(keyboardNav.mouseOnlyFailed),
        "phone layout": Boolean(mobileFailed),
        "text resizing": Boolean(textResizeSignals.failed),
        "display preferences": Boolean(userPreferences.failed),
        // A crashed renderer takes out every probe after it, each caught and
        // logged so the scan still returns a report. That resilience is
        // right, and silently dropping the checks is not: a reader would be
        // told nothing about reading order on a page where the check never
        // ran. Anything that could not run says so here.
        "reading order": Boolean(readingOrder.failed),
        "reading level": Boolean(readability.failed),
        // Also when the page has more bordered controls than are read: the
        // rest were never looked at.
        "control boundaries": !controlBoundaries || controlBoundaries.limitReached,
        // The re-audit's rule, applied to the re-audit's own passes: a
        // check that dies says so, or its silence reads as coverage.
        "state changes": activation === undefined,
        "dark-scheme contrast": Boolean(darkContrastFailed),
        "phone-width contrast": Boolean(mobileContrastFailed),
        // Three that used to fail without a word: the screen-reader walk,
        // the 320px reflow measurement (its own catch swallowed the
        // error), and the dialog probe when it was skipped or threw.
        "screen reader names": screenReaderFailed || screenReaderNames.truncated,
        "320px reflow": !mobileFailed && !mobileSignals.reflow320,
        "256px-tall reflow": !reflowHeight,
        "open dialogs": !dialogProbeRan && domSignals.dialogs.some((d) => d.selector),
        "dialog openers": dialogOpeners === undefined && (domSignals.widgets ?? []).some((w) => w.kind === "dialog-trigger"),
        "form errors": formErrors === undefined && formsToSubmit,
      };
      const incompleteChecks = INCOMPLETE_CHECKS.filter((check) => unfinished[check]);

      return {
        dialogKeyboard,
        dialogOpeners,
        hoverContent,
        structure,
        languageBlocks,
        captchas,
        inputChange,
        unreachableFields,
        stateContrast,
        userPreferences,
        readingOrder,
        readability,
        reflowHeight,
        pixelContrast,
        contrastOpenElsewhere,
        openedPanels,
        formErrors,
        pageTitle: domSignals.pageTitle,
        finalUrl: page.url(),
        axe,
        ariaSnapshot,
        domSignals,
        renderTimeMs: Date.now() - start,
        phaseMs,
        screenshotBase64: screenshotBuffer.toString("base64"),
        previewShot,
        phoneShot,
        screenshotBehindConsentBase64: behindConsentShot
          ? (behindConsentShot as Buffer).toString("base64")
          : undefined,
        fullPageScreenshot,
        boundingBoxes,
        elementScreenshots: Object.fromEntries(
          Object.entries(mergedElementScreenshots).map(([sel, shot]) => [sel, shot.image])
        ),
        elementBoxes: Object.fromEntries(
          Object.entries(mergedElementScreenshots).flatMap(([sel, shot]) => (shot.box ? [[sel, shot.box]] : []))
        ),
        typographyBlocks,
        keyboardNav,
        mobileSignals,
        darkPatternSignals,
        frameSelectors,
        controlBoundaries,
        activation,
        darkContrast,
        mobileContrast,
        screenReaderScript,
        screenReaderNames,
        textResizeSignals,
        incompleteChecks,
      };
    } finally {
      page.off("response", onResponse);
    }
  }, budgetMs, auth?.kind === "session" ? auth.state : undefined);
}
