import type { AccessibilityFinding } from "../api/scanClient";
import { t } from "./strings";

// Two questions about a finding, answered separately because they are
// separate questions — and trying to answer both with one badge is what kept
// putting the wrong word on the card.
//
//   1. Who picks this up, and where is the change made?
//   2. Is this one of the things the owner could check themselves?
//
// A single "method" badge carrying both, with values like "Screen reader" and
// "Keyboard test", reads as a contradiction on any finding whose own
// instruction is to add an attribute: a dialog with no name is fixed in the
// markup, whoever suffers when it is missing.
//
// So the badge answers the first question, where nearly every answer is "code"
// — this tool reads markup and stylesheets, so almost everything it can see is
// fixed in one or the other. What is *not* fixed in code is worth naming
// precisely, because sending a copywriting problem to a developer wastes both
// of them. The keyboard mark answers the second question on its own, alongside.

export type FixOwner = "code" | "content" | "design" | "document";

export interface FixKind {
  key: FixOwner;
  readonly label: string;
  readonly hint: string;
}

// The label and hint are getters so they are translated when they are read,
// at render time, in whatever language the reader has switched to. A plain
// t() call here would run once, when this module loads, before the widget
// has set a language at all.
export const FIX_KINDS: Record<FixOwner, FixKind> = {
  code: {
    key: "code",
    get label() {
      return t("Code fix");
    },
    // "Markup or the stylesheet" is two pieces of jargon in one sentence, on
    // a report written for the person who owns the site rather than the one
    // who builds it. They do not need the names of the files.
    get hint() {
      return t("Your developer fixes this.");
    },
  },
  content: {
    key: "content",
    get label() {
      return t("Content fix");
    },
    get hint() {
      return t("Your content editor fixes this.");
    },
  },
  design: {
    key: "design",
    get label() {
      return t("Design fix");
    },
    // Somebody does eventually change a stylesheet, and saying "code fix"
    // sends it to the wrong desk anyway: a developer handed "make these
    // targets bigger" has to invent a size, a colour or a spacing, which is
    // not their decision to make. The decision comes first and belongs to
    // whoever owns how the page looks.
    get hint() {
      return t("Your designer picks the new style. Your developer applies it.");
    },
  },
  document: {
    key: "document",
    get label() {
      return t("Document fix");
    },
    get hint() {
      return t("The PDF's author fixes this.");
    },
  },
};

// Wording decisions. Everything not listed here or below is code, which is
// the honest default rather than a guess.
const CONTENT_RULES = new Set([
  "link-text-vague",
  "video-caption",
  "component-submit-clarity",
  "readability-dense-prose",
  // Naming an image, a link or a button is a wording decision. A developer
  // handed "describe the image" has to invent the description, which is
  // somebody else's call — same reasoning as link-text-vague above.
  "sr-filename-alt",
  "sr-vague-link-name",
  "sr-vague-button-name",
]);

// media- joins dark- here because captioning a video is not a code change.
// It is done by whoever made the recording, or in the account of whichever
// site hosts it — a developer handed "add captions" has nothing to edit.
const CONTENT_PREFIXES = ["dark-", "media-"];

// interaction- is the opposite case to media-: what a page listens for, and
// what it does when the event fires, is decided in code and nowhere else.
// It falls to the code default below, which is stated here because the
// prefix sits next to one that deliberately does not.

// Decisions about how the page looks: a size, a colour, a spacing, a weight.
// These do end in a stylesheet, and that is not the useful thing to say about
// them — a developer given "make the tap targets bigger" has to pick a size,
// which is somebody else's decision. Reported as a design fix so it reaches
// that person first.
//
// The typography notes are all of this kind, and every one of them carried a
// "Code fix" mark while sitting under a heading that called them notes on the
// design.
const DESIGN_RULES = new Set([
  // Text on a picture: which panel, shade or crop fixes it is a design call.
  "contrast-over-image",
  "mobile-tap-target",
  "mobile-target-spacing",
  "mobile-sticky-coverage",
  "link-in-text-block",
  "color-contrast",
  "keyboard-faint-focus",
  "keyboard-no-visible-focus",
  "component-required-cue",
]);

const DESIGN_PREFIXES = ["typo-"];

/**
 * Which desk a rule belongs to, from its id alone.
 *
 * Split out from fixKindForFinding for the undecided checks, which are rolled
 * up per rule and never become findings — they still have to say who acts on
 * them, and the answer is the same one the findings use.
 */
export function fixKindForRule(ruleId: string | undefined): FixKind {
  const id = ruleId ?? "";
  // office- is the linked Word, Excel and PowerPoint files, which the scan
  // counts and never opens. Like a PDF, the fix is made in the file by
  // whoever made it, and no one working on the page can make it.
  if (id.startsWith("pdf-") || id.startsWith("office-")) return FIX_KINDS.document;
  if (CONTENT_RULES.has(id) || CONTENT_PREFIXES.some((p) => id.startsWith(p))) {
    return FIX_KINDS.content;
  }
  if (DESIGN_RULES.has(id) || DESIGN_PREFIXES.some((p) => id.startsWith(p))) {
    return FIX_KINDS.design;
  }
  return FIX_KINDS.code;
}

/**
 * The "Who fixes this" sentence for one rule, where the desk's own sentence
 * would be too general to act on.
 *
 * The four desk sentences above answer "which kind of person". Read on a
 * card about a vague link, "whoever writes the page" left the owner asking
 * who that is and what they should change; on a video it named the wrong
 * person outright, since captions are added where the video is hosted. So a
 * rule whose answer is narrower than its desk names the person and the
 * change. Everything not listed keeps its desk's sentence. English keys,
 * translated through t() at render time like the desk sentences.
 */
const LINK_WORDS =
  "Your content editor fixes this.";
const VIDEO_CAPTIONS =
  "The video account's owner fixes this, on YouTube or Vimeo for example. Captions go there, not in your site.";
const CONSENT_BANNER_SETTINGS =
  "Your cookie banner's owner fixes this.";
const PRESSURE_WARNING =
  "Your marketing team fixes this.";
const FOCUS_OUTLINE =
  "Your designer draws the keyboard outline. Your developer adds it.";
const TARGET_SIZE =
  "Your designer makes these bigger on phones, or spaces them out. Your developer applies it.";
const TYPE_SETTINGS =
  "Your designer sets the type size, weight, line spacing and letter spacing. Your developer applies it.";
const MARKETING_DECISION =
  "Your marketing or sales team fixes this.";

export const RULE_HINTS: Record<string, string> = {
  "link-text-vague": LINK_WORDS,
  "sr-vague-link-name": LINK_WORDS,
  "sr-vague-button-name":
    "Your content editor fixes this.",
  "sr-filename-alt":
    "Your content editor fixes this.",
  "video-caption": VIDEO_CAPTIONS,
  "media-video-captions": VIDEO_CAPTIONS,
  "media-embedded-player": VIDEO_CAPTIONS,
  "media-audio-transcript":
    "The recording's author fixes this.",
  "media-video-descriptions":
    "The video's author fixes this.",
  "component-submit-clarity":
    "Your content editor fixes this.",
  "readability-dense-prose":
    "Your content editor fixes this.",
  "dark-consent-no-reject":
    "Your cookie banner's owner fixes this.",
  "dark-consent-asymmetry": CONSENT_BANNER_SETTINGS,
  "dark-preselected-optin":
    "The form's owner fixes this.",
  "dark-confirmshaming":
    "Your marketing team fixes this.",
  "dark-fake-scarcity": PRESSURE_WARNING,
  "dark-fake-urgency": PRESSURE_WARNING,
  "color-contrast":
    "Your designer picks a stronger colour. Your developer swaps it in.",
  "link-in-text-block":
    "Your designer marks links without relying on colour. Your developer adds it.",
  "keyboard-faint-focus": FOCUS_OUTLINE,
  "keyboard-no-visible-focus": FOCUS_OUTLINE,
  "mobile-tap-target": TARGET_SIZE,
  "mobile-target-spacing": TARGET_SIZE,
  "mobile-sticky-coverage":
    "Your designer decides how much of the screen the fixed bar may cover. Your developer shrinks it.",
  "component-required-cue":
    "Your designer marks required fields. Your developer adds it.",
};

/** The "Who fixes this" sentence for a finding, in the reader's language:
 *  the rule's own where it has one, the desk's otherwise. A dark pattern
 *  with no rule of its own (the AI review writes those) names the people
 *  who decide marketing, for the reason fixKindForFinding gives. */
export function fixHint(finding: AccessibilityFinding): string {
  const id = finding.ruleId ?? "";
  if (RULE_HINTS[id]) return t(RULE_HINTS[id]);
  if (id.startsWith("typo-")) return t(TYPE_SETTINGS);
  if (finding.category === "dark-pattern") return t(MARKETING_DECISION);
  return fixKindForFinding(finding).hint;
}

/** Every rule-specific sentence, for the voice tests. */
export const ALL_RULE_HINTS: string[] = [...new Set([...Object.values(RULE_HINTS), TYPE_SETTINGS, MARKETING_DECISION])];

export function fixKindForFinding(finding: AccessibilityFinding): FixKind {
  // Category before rule id. A dark pattern is a marketing decision whatever
  // produced the finding, and routing by rule id alone sent two kinds of them
  // to a developer: AI-written ones, which carry no rule id at all and fell
  // through to the "code" default, and any deterministic rule not spelled
  // with the dark- prefix. Reported on a countdown-pressure card wearing
  // "Code fix" — a ticking timer that resets on reload is a marketing trick,
  // and removing it is not a developer's call to make.
  if (finding.category === "dark-pattern") return FIX_KINDS.content;
  return fixKindForRule(finding.ruleId);
}

/**
 * Whether a keyboard-only pass would find this.
 *
 * Kept as its own mark rather than folded into the badge above, because it
 * answers the other question: not who fixes it — these are code fixes like
 * most of the report — but whether the owner can confirm it themselves, right
 * now, by putting the mouse aside. That group is the first tier of the
 * testing pyramid this checker's keyboard layer is built on, and it is the
 * only part of the report that needs no tools and nobody else to verify.
 *
 * A missing skip link is deliberately not here. A keyboard pass can find a
 * thing that behaves wrongly, but not a thing that was never built: there is
 * nothing to tab to. Reading order stays, by the same test — the controls are
 * there, and tabbing them shows the order is wrong.
 */
const KEYBOARD_CHECKS = new Set([
  "keyboard-focus-trap",
  "keyboard-mouse-only",
  "keyboard-no-visible-focus",
  "keyboard-faint-focus",
  "dialog-keyboard-trap",
  "dialog-no-escape",
  "dialog-focus-not-moved",
  "dialog-focus-lost-on-close",
  "reading-order-mismatch",
  "forced-colors-focus-lost",
]);

/**
 * Whether a model wrote this finding rather than a rule.
 *
 * Kept as its own mark, next to the keyboard one, because it answers the same
 * kind of question: how much to trust it before acting. The AI pass reads a
 * page the way a person might and catches things no rule can express, and it
 * is also the only part of this report that can be confidently wrong.
 *
 * It had a marker until the badge was split in two, and then lost it — the
 * fix-kind badge asks who does the work, and for an AI finding the answer is
 * usually "a developer", which is true and says nothing about where it came
 * from. Provenance and workload are different questions, as that split was
 * supposed to establish.
 */
export function isAiFinding(finding: AccessibilityFinding): boolean {
  return finding.source === "ai-review";
}

export const AI_HINT =
  "Our AI wrote this. Check the element first.";

/** The test a reader can make at the keyboard, written for the rule. */
export const KEYBOARD_STEPS: Record<string, string> = {
  "keyboard-focus-trap":
    "Press Tab until you reach this element, then keep pressing. Focus should move on to the next item.",
  "keyboard-mouse-only":
    "Press Tab through the page. Focus should stop on this element, and Enter should activate it.",
  "keyboard-no-visible-focus":
    "Press Tab until you reach this element. A visible outline should show where you are.",
  "keyboard-faint-focus":
    "Press Tab until you reach this element. Its outline should be easy to see against the background.",
  "dialog-keyboard-trap":
    "With the pop-up open, press Escape, then Tab. One of them should take you out of it.",
  "dialog-no-escape":
    "With the pop-up open, press Escape. It should close.",
  "dialog-focus-not-moved":
    "When the pop-up opens, press Tab once. Focus should land inside the pop-up.",
  "dialog-focus-lost-on-close":
    "Close the pop-up with the Escape key, then press Tab once. You should still be where you were on the page.",
  "reading-order-mismatch":
    "Press Tab through this part of the page. Focus should move in the order the items appear on screen.",
  "forced-colors-focus-lost":
    "Turn on High Contrast in Windows, then press Tab to this element. Its outline should still show.",
};

export const KEYBOARD_HINT =
  "Without the mouse, move through the page with Tab, Enter and Escape.";

// The two hints above, in the reader's language. The constants stay English
// because each one is also its own key in t(), and a constant cannot follow
// the language switcher: it is fixed when this module loads. Render these
// instead of the constants.
export function aiHint(): string {
  return t(AI_HINT);
}

export function keyboardHint(finding?: AccessibilityFinding): string {
  return t(KEYBOARD_STEPS[finding?.ruleId ?? ""] ?? KEYBOARD_HINT);
}

export function isKeyboardCheck(finding: AccessibilityFinding): boolean {
  return KEYBOARD_CHECKS.has(finding.ruleId ?? "");
}

/* How a finding was established, said beside the claim. The report says what a
   person can or cannot do; this line says what that rests on. English keys,
   rendered through t() at the call site. */
export const METHOD_LINE = {
  automated: "Found by an automated check.",
  "ai-review": "From the AI review. Not confirmed.",
} as const satisfies Record<AccessibilityFinding["source"], string>;

export function methodLine(finding: AccessibilityFinding): string {
  return t(METHOD_LINE[finding.source]);
}
