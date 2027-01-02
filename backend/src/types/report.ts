import { z } from "zod";

// Upper bounds on every list a report carries. A report is also a request
// body (saved history, tickets, the e-mailed report), and zod 3 has no
// patch for GHSA-mrhx-c7xc-m3w5, memory exhaustion on an array with no
// length cap. Each bound is far above what a scan produces: the
// screen-reader script stops at 120 lines, WCAG 2.2 has 87 criteria, and
// the busiest page in the test fixtures and the live checks of 18 December
// 2026 gave under 100 findings.
const LIMIT = { findings: 5000, lines: 1000, criteria: 200, list: 500 } as const;

export const severitySchema = z.enum(["critical", "serious", "moderate", "minor"]);
export type Severity = z.infer<typeof severitySchema>;

export const findingSourceSchema = z.enum(["automated", "ai-review"]);
export type FindingSource = z.infer<typeof findingSourceSchema>;

// "accessibility" drives the 0-100 score (WCAG-groundable, from axe + the AI
// judgment layer). "design-clarity" and "dark-pattern" are AI-only, reported
// separately so they don't muddy the accessibility score's meaning — a page
// can be perfectly WCAG-conformant and still use manipulative checkout UX.
export const findingCategorySchema = z.enum(["accessibility", "design-clarity", "dark-pattern"]);
export type FindingCategory = z.infer<typeof findingCategorySchema>;

export const accessibilityFindingSchema = z.object({
  id: z.string(),
  source: findingSourceSchema,
  severity: severitySchema,
  category: findingCategorySchema,
  wcagCriterion: z.string().optional(),
  // WCAG conformance level (A/AA/AAA), derived from axe's tags — only set
  // for category:"accessibility" findings from the automated layer. AI
  // findings aren't asked to classify formal conformance level.
  wcagLevel: z.enum(["A", "AA", "AAA"]).optional(),
  selector: z.string(),
  elementSnippet: z.string().optional(),
  // A colour that would pass, for a contrast failure. Keeps the original hue
  // and saturation and moves only lightness, so the suggestion is still
  // recognisably the same colour rather than "use black".
  suggestedColour: z
    .object({
      from: z.string(),
      to: z.string(),
      background: z.string(),
      ratio: z.number(),
      required: z.number(),
    })
    .optional(),
  // A short headline for the finding (roughly 4-8 words). Deterministic
  // findings get theirs from the widget's plain-language map; AI findings
  // supply their own, because only the model knows what it just wrote about.
  title: z.string().optional(),
  description: z.string(),
  suggestedFix: z.string(),
  ruleId: z.string().optional(),
  // The finding's identity across scans — see services/merge/fingerprint.
  // Optional so older stored reports still parse.
  fingerprint: z.string().optional(),
  // The US federal test this fails, as "6.A": see conformance/ictBaseline.
  ictBaseline: z.string().optional(),
  // What the site's owner decided about this finding, when a signed-in
  // caller has said. Attached by the scan route from the triage table;
  // never produced by the pipeline itself.
  triage: z
    .object({
      state: z.enum(["open", "ignored", "false-positive", "fixed"]),
      note: z.string().nullable(),
      decidedBy: z.string(),
      decidedAt: z.string(),
    })
    .optional(),
  // Link to an official explanation of the rule — axe findings get their
  // Deque University help page; other findings may link to relevant W3C
  // guidance. Rendered as a "Learn more" link in the widgets.
  helpUrl: z.string().optional(),
  confidence: z.enum(["high", "medium", "low"]).optional(),
  // What the check read off this one element (services/evidence): the two
  // colours and their ratio for contrast, the failed checks in axe's own
  // words for every other axe rule. Facts, not advice.
  measured: z.array(z.string().max(300)).max(6).optional(),
  // The part of elementSnippet the fault sits in, and what is wrong there.
  // `mark` is a substring of the snippet. Written only when the captured
  // markup itself shows the fault.
  codeNotes: z
    .array(z.object({ mark: z.string().max(300), note: z.string().max(240) }))
    .max(6)
    .optional(),
  // Two or three words from the first code note, for the label a client
  // draws on the screenshot beside the element's tag.
  pin: z.string().max(60).optional(),
  // Base64 JPEG thumbnail of the flagged element, cropped from a full-page
  // screenshot server-side. Omitted when the element couldn't be located
  // or the thumbnail cap for this scan was reached — see routes/scan.ts.
  elementScreenshot: z.string().optional(),
  // Where the flagged element sits inside that thumbnail, as fractions (0..1)
  // of its width and height. Only set when the thumbnail is a padded crop whose
  // origin is known (the full-page fallback); element captures that are the
  // element itself carry none, and need none.
  elementBox: z
    .object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })
    .optional(),
  // Set only when there is no screenshot and the page could tell us why —
  // the element is hidden, or parked off-screen until it is used. Both are
  // usually correct behaviour, and saying so is what stops a picture-less
  // finding reading as a broken report.
  pictureNote: z.string().optional(),
  // The same note as data, for the widget to word in the reader's language:
  // which of the capture pass's reasons, and the consent frame's host when
  // the element lives inside one.
  pictureReason: z
    .enum(["hidden", "offscreen", "missing", "too-large", "no-usable-image", "not-attempted", "unreachable"])
    .optional(),
  pictureFrame: z.string().optional(),
  // Set when the picture is not simply the element, because the element
  // could not be photographed on its own: "container", the visible part of
  // the page a hidden element is folded into; "focused", a skip link shown
  // with the keyboard on it; "top", the top of a region too tall to picture
  // whole; "covered", the screen at the element's spot with something lying
  // over it. The widget says which under the picture.
  pictureShows: z.enum(["container", "focused", "top", "covered"]).optional(),
  // One sentence from the age-inclusive review on how this measured finding
  // lands for visitors past sixty. Its own field, not folded into the
  // description: rules with a plain-language account show that account
  // instead of the description, which made the first shipped note invisible
  // on the very rule it attached to.
  ageNote: z.string().optional(),
  // What the AI review said about this same fault on this same element,
  // when a rule had already measured it (foldAiIntoMeasured). Supporting
  // evidence on the measured card, never a card of its own and never in the
  // score: one repair is counted once.
  aiSupport: z.string().optional(),
  // For images missing alt text: an AI-generated, ready-to-use alt-text
  // suggestion based on looking at the actual image (see aiReview/
  // suggestAltText.ts). Present only when the AI layer ran and produced one.
  // An empty string is meaningful — it signals the image looks purely
  // decorative and should get alt="" so assistive tech skips it. Undefined
  // means no suggestion was generated (no key, not an image finding, etc.).
  suggestedAltText: z.string().optional(),
  // The AI fix: the failing element's own markup with the fault corrected
  // (aiReview/suggestCodeFix.ts). `before` is the captured snippet it was
  // written against, so the reader sees the change and not only the result.
  // Present only when the AI layer ran, the element had a snippet, and the
  // answer passed validateCodeFix. Absent means no fix, never "nothing to fix".
  suggestedCode: z
    .object({
      before: z.string(),
      after: z.string(),
      note: z.string().optional(),
      model: z.string(),
    })
    .optional(),
  // A plain-language rewrite of an axe finding by the self-hosted model
  // (services/plainLanguage/). Words only: severity, criterion and score are
  // never the model's. Absent when the layer is not set up, was switched
  // off, or did not reach this rule within its budget.
  plain: z
    .object({
      title: z.string(),
      explanation: z.string(),
      fix: z.string(),
      model: z.string(),
      lang: z.string(),
    })
    .optional(),
});
export type AccessibilityFinding = z.infer<typeof accessibilityFindingSchema>;

// Shape Claude must return — no id/source (assigned during merge).
export const aiFindingSchema = z.object({
  severity: severitySchema,
  category: findingCategorySchema,
  wcagCriterion: z.string().optional(),
  selector: z.string(),
  // Short headline, so the report can lead with a scannable summary instead
  // of a paragraph. Optional: an older/omitting response still validates and
  // the widget falls back to the description.
  title: z.string().optional(),
  description: z.string(),
  suggestedFix: z.string(),
  // Defaulted rather than required: the model sometimes omits it, and throwing
  // away a substantive, already-paid-for finding over a missing confidence
  // rating is a bad trade. "medium" is the honest assumption when unstated.
  confidence: z.enum(["high", "medium", "low"]).default("medium"),
});
export type AiFinding = z.infer<typeof aiFindingSchema>;

export const aiReviewResponseSchema = z.object({
  findings: z.array(aiFindingSchema).max(LIMIT.findings),
});
export type AiReviewResponse = z.infer<typeof aiReviewResponseSchema>;

export const severitySummarySchema = z.object({
  critical: z.number(),
  serious: z.number(),
  moderate: z.number(),
  minor: z.number(),
  total: z.number(),
});
export type SeveritySummary = z.infer<typeof severitySummarySchema>;

export const aiReviewStatusSchema = z.enum([
  "completed",
  "skipped_no_key",
  "skipped_timeout",
  "skipped_error",
  "disabled_by_request",
]);
export type AiReviewStatus = z.infer<typeof aiReviewStatusSchema>;

// Why a failed AI review failed, in coarse terms. A small fixed set, never a
// raw error message: this crosses a public API boundary.
export const plainLanguageMetaSchema = z.object({
  status: z.enum(["completed", "partial", "timed_out", "failed", "not_configured", "disabled_by_request", "off_for_scans"]),
  model: z.string().optional(),
  /** axe rules on the page, and how many of them the model rewrote. */
  rules: z.number(),
  rewritten: z.number(),
  ms: z.number(),
});
export type PlainLanguageMeta = z.infer<typeof plainLanguageMetaSchema>;

export const aiReviewErrorKindSchema = z.enum([
  "overloaded",
  "invalid_request",
  "auth",
  "truncated",
  "malformed",
  "unknown",
]);

export const categorySummarySchema = z.object({
  accessibility: z.number(),
  designClarity: z.number(),
  darkPattern: z.number(),
});
export type CategorySummary = z.infer<typeof categorySummarySchema>;

// One announcement in the screen-reader preview — see
// services/screenReader/analyzeScreenReader.ts. An approximation of what a
// screen reader says, not a recording of any specific one.
export const screenReaderLineSchema = z.object({
  text: z.string(),
  kind: z.enum([
    "landmark",
    "heading",
    "link",
    "button",
    "image",
    "field",
    "list",
    "table",
    "frame",
    "text",
  ]),
  selector: z.string(),
  issue: z.string().optional(),
  // "missing": no accessible name at all — axe already cards those, so the
  // preview shows them and the findings list does not (one fault, one card).
  // "unhelpful": a name exists and tells the listener nothing — a filename
  // alt, "click here", "×". axe passes every one of these, so these lines
  // are the ONLY evidence, and the emitter turns them into findings.
  issueKind: z.enum(["missing", "unhelpful"]).optional(),
});
export type ScreenReaderLine = z.infer<typeof screenReaderLineSchema>;

export const screenReaderScriptSchema = z.object({
  lines: z.array(screenReaderLineSchema).max(LIMIT.lines),
  truncated: z.boolean(),
});
export type ScreenReaderScript = z.infer<typeof screenReaderScriptSchema>;

// WCAG 2.1 A/AA conformance, criterion by criterion — the standard EN 301 549
// (and so the European Accessibility Act) points at. There is deliberately no
// "pass" status: a scan can evidence a failure, never conformance.
export const criterionResultSchema = z.object({
  id: z.string(),
  name: z.string(),
  level: z.enum(["A", "AA"]),
  coverage: z.enum(["automated", "partial", "manual"]),
  plain: z.string(),
  failing: z.string(),
  status: z.enum(["failed", "no-issues-found", "needs-review", "not-measured"]),
  findingCount: z.number(),
  // Present only on "not-measured": the checks that were meant to decide this
  // row and did not, in the render's own words.
  notMeasured: z.array(z.string()).max(LIMIT.list).optional(),
  // 4.1.1 Parsing only: listed for completeness, never assessed, and not a
  // question for a human either. See wcagCriteria.
  alwaysSatisfied: z.boolean().optional(),
});

// What changes when the EU's cited standard moves to WCAG 2.2. EN 301 549
// v4.1.1 adopts it and was published on 2 September 2026; its citation in
// the Official Journal is still pending (see wcag22Readiness). Kept separate from the conformance summary on
// purpose: reporting a site as failing something it is not yet required to
// meet would be the same overclaim this report refuses elsewhere.
export const wcag22CriterionSchema = z.object({
  id: z.string(),
  name: z.string(),
  level: z.enum(["A", "AA"]),
  coverage: z.enum(["automated", "manual"]),
  plain: z.string(),
  failing: z.string(),
  whyManual: z.string().optional(),
  status: z.enum(["already-failing", "no-issues-found", "needs-review", "not-measured"]),
  findingCount: z.number(),
});

export const wcag22ReadinessSchema = z.object({
  standard: z.string(),
  expectedFrom: z.string(),
  criteria: z.array(wcag22CriterionSchema).max(LIMIT.criteria),
  alreadyFailing: z.number(),
  needsReview: z.number(),
  total: z.number(),
  parsingNoLongerCounts: z.boolean(),
});

export const conformanceSummarySchema = z.object({
  standard: z.string(),
  failed: z.number(),
  noIssuesFound: z.number(),
  needsReview: z.number(),
  // Optional so reports produced before the field existed still parse at
  // the email endpoint — the widget's own wire type always said optional.
  notMeasured: z.number().optional(),
  total: z.number(),
  failedByLevel: z.object({ A: z.number(), AA: z.number() }),
  criteria: z.array(criterionResultSchema).max(LIMIT.criteria),
});
export type ConformanceSummaryReport = z.infer<typeof conformanceSummarySchema>;

/**
 * A person's recorded decision on a criterion the scan could not settle.
 *
 * Carried on the report so the conformance report the widget builds can be
 * finished. Attached only for a caller who identified themselves — verdicts
 * belong to an account, and an anonymous scan of somebody else's site must
 * never surface what they decided about it.
 */
export const reportVerdictSchema = z.object({
  criterion: z.string(),
  status: z.enum(["supports", "partially-supports", "does-not-support", "not-applicable", "unresolved"]),
  note: z.string().nullable(),
  decidedBy: z.string(),
  decidedAt: z.string(),
});
export type ReportVerdict = z.infer<typeof reportVerdictSchema>;

/**
 * The documents a page links to: PDFs and Word, Excel and PowerPoint files.
 *
 * Counted on every page scan, because a page whose forms are all PDFs is not
 * described by a report that mentions none. A page scan opens a small sample
 * of the PDFs (services/documents/linkedDocuments.ts); the rest, and every
 * office file, are counted and say why they were not opened.
 *
 * Nothing here reaches `findings`, the summary or the score. What is wrong
 * with a linked document is wrong with the document, and scoring the page
 * for it would mark the page down for a file it only points at.
 */
export const linkedDocumentSchema = z.object({
  url: z.string(),
  kind: z.enum(["pdf", "word", "excel", "powerpoint"]),
  // The words of the first link that pointed at it.
  text: z.string(),
  // How many links on the page point at it.
  links: z.number(),
  // On the scanned page's own origin. A file on another host may still be
  // the owner's (a CDN), which is for a person to say.
  sameOrigin: z.boolean(),
  status: z.enum(["checked", "not-checked"]),
  // Present on every "not-checked" entry: the one reason it was not opened.
  reason: z
    .enum([
      // Word, Excel, PowerPoint: counted, never opened.
      "office-file",
      // On another origin. Opening it would scan somebody else's property.
      "other-site",
      // A page scan opens the first few PDFs and counts the rest.
      "beyond-sample",
      // The download failed, was refused, or the file was not a PDF.
      "could-not-open",
      // The sample's time allowance ended first.
      "out-of-time",
      // The page was scanned signed in, and the document fetch is not.
      "behind-login",
      // A site audit counts documents and opens none.
      "site-audit",
    ])
    .optional(),
  // Present only on "checked".
  check: z
    .object({
      pages: z.number(),
      // The checker reads the first pages of a long document, not all of it.
      pagesRead: z.number(),
      tagged: z.boolean(),
      title: z.string().nullable(),
      // The document's own faults, in the same shape as a page's findings so
      // a reader of the JSON needs no second vocabulary. Never merged into
      // the page's findings.
      findings: z.array(accessibilityFindingSchema).max(LIMIT.findings),
    })
    .optional(),
});
export type LinkedDocument = z.infer<typeof linkedDocumentSchema>;

export const documentInventorySchema = z.object({
  // Distinct documents, by kind.
  counts: z.object({
    pdf: z.number(),
    word: z.number(),
    excel: z.number(),
    powerpoint: z.number(),
  }),
  total: z.number(),
  otherSites: z.number(),
  pdfChecked: z.number(),
  pdfNotChecked: z.number(),
  pdfWithFaults: z.number(),
  // The render reads a capped number of a page's links. Present only when
  // the page had more: how many were not read, which makes the counts above
  // a floor.
  linksNotRead: z.number().optional(),
  items: z.array(linkedDocumentSchema).max(LIMIT.list),
});
export type DocumentInventory = z.infer<typeof documentInventorySchema>;

// A third-party accessibility overlay seen on the scanned page. See
// services/overlay/analyzeOverlay.ts for the vendor table and for why this
// is a statement on `meta` and not a finding: it has no severity, no
// criterion and no fix, and the score never sees it.
export const detectedOverlaySchema = z.object({
  // The vendor's name as the vendor writes it.
  vendor: z.string(),
  // The script as the page loaded it, query string removed. Absent when the
  // widget was on the page and its script came from an address this scan
  // does not recognise (a copy the site serves itself).
  scriptUrl: z.string().optional(),
  // Whether the element the vendor's script builds was in the document when
  // the page was measured. False means the script tag was there and the
  // widget had not started in this browser, so the report must not say the
  // findings were measured with it on.
  widgetOnPage: z.boolean(),
});
export type DetectedOverlay = z.infer<typeof detectedOverlaySchema>;

/**
 * A check a person makes by hand, written for the page that was scanned.
 *
 * Built from what the scan saw (services/manualChecks/buildManualChecks.ts):
 * a page with a form is told how to test that form, and a page with no video
 * is not told about captions. Each one names the page's own elements, gives
 * numbered steps, and says what a pass and a fail look like.
 *
 * Not findings and not `undecidedChecks`. A finding is a fault the scan can
 * state, and an undecided row is something the engine ran and could not
 * settle. These are the tests no engine runs: whether a description says
 * what its image shows, whether focus comes back when a dialog closes.
 * Nothing here is counted, scored or put in the conformance table.
 */
export const manualCheckTargetSchema = z.object({
  selector: z.string(),
  // What a person would call it: a field's label, an image's description, a
  // video's title, a button's words.
  label: z.string().optional(),
  // A fact that helps find or judge it: an image's file name, a form's
  // fields, whether a video has a captions track.
  detail: z.string().optional(),
});
export type ManualCheckTarget = z.infer<typeof manualCheckTargetSchema>;

export const manualCheckSchema = z.object({
  // The kind of check, stable across scans and pages: "form-errors",
  // "media-captions". A site audit groups pages by it.
  id: z.string(),
  title: z.string(),
  criteria: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      level: z.enum(["A", "AA"]),
      // True for a criterion WCAG 2.2 added. The report's legal standard is
      // WCAG 2.1 (see wcag22ReadinessSchema), so the reader is told which
      // of a check's criteria is not yet part of it.
      newIn22: z.boolean().optional(),
    })
  ).max(LIMIT.list),
  // What the scan saw on this page that the check is about, with counts.
  found: z.string(),
  // Why a person has to make it: what the scan measured and where it stops.
  why: z.string(),
  // What the tester needs to hand: a keyboard, a screen reader, sound.
  needs: z.string(),
  // The page's own elements the check applies to, the first few of them.
  targets: z.array(manualCheckTargetSchema).max(LIMIT.list),
  // How many there are in all. Zero for a check of the page as a whole.
  targetCount: z.number(),
  steps: z.array(z.string()).max(LIMIT.list),
  pass: z.string(),
  fail: z.string(),
});
export type ManualCheck = z.infer<typeof manualCheckSchema>;

export const accessibilityReportSchema = z.object({
  // Checks for a person, written from what this scan saw. Optional so
  // reports stored before the field existed still parse; absent for a PDF.
  manualChecks: z.array(manualCheckSchema).max(LIMIT.list).optional(),
  // The documents this page links to. Optional so reports stored before the
  // field existed still parse; absent also when the page links to none.
  documents: documentInventorySchema.optional(),
  // See reportVerdictSchema. Absent for anonymous scans and for a site
  // nobody has answered a question about yet.
  verdicts: z.array(reportVerdictSchema).max(LIMIT.findings).optional(),
  // Present only when the scan was saved: the caller sent an API key and
  // storage is configured. Absent for anonymous scans, which is the default.
  savedAs: z.string().optional(),
  url: z.string(),
  scannedAt: z.string(),
  score: z.number(),
  // summary and score are both computed from category:"accessibility"
  // findings only — see services/merge/scoring.ts.
  summary: severitySummarySchema,
  categorySummary: categorySummarySchema,
  findings: z.array(accessibilityFindingSchema).max(LIMIT.findings),
  // Optional so an older client (or a render where the walk failed) still
  // validates — the widget hides the preview when it's absent.
  screenReaderScript: screenReaderScriptSchema.optional(),
  // Optional so an older client still validates.
  conformance: conformanceSummarySchema.optional(),
  wcag22: wcag22ReadinessSchema.optional(),
  // Downscaled base64 JPEG of the page as a sighted visitor first sees it.
  // Powers the vision simulators in the widget, which re-filter this one
  // image client-side rather than asking the server to render variants.
  /**
   * What the engine checked and could not settle, for a person to judge.
   *
   * Deliberately not findings. A finding is a fault we are willing to state,
   * and these are the cases axe refuses to state precisely so that its
   * violations can be trusted — text over a photograph, a video it cannot
   * watch. Turning them into findings would import exactly the false
   * positives that discipline exists to prevent, and inflate a count the
   * score is computed from.
   *
   * They are also not nothing, which is what they were until now. Dropping
   * the array made a page with ninety-five undecided contrast pairs look
   * identical to one with none.
   *
   * Named for the engine's uncertainty rather than "needs review", which is
   * already the conformance table's word for a WCAG criterion nothing decided.
   * Two different questions, and they should not share a name.
   */
  // The menu as it appeared, in order. Carried per page purely so the
  // crawler can compare pages against each other for WCAG 3.2.3 and 3.2.4 —
  // a single page cannot be inconsistent with itself, so the widget shows
  // nothing from this on a one-page scan.
  navigation: z
    .array(z.object({ text: z.string(), href: z.string() }))
    .optional(),
  undecidedChecks: z
    .array(
      z.object({
        ruleId: z.string(),
        // How many places on the page the engine could not settle.
        count: z.number(),
        help: z.string(),
        helpUrl: z.string().optional(),
      })
    )
    .optional(),
  pagePreview: z.string().optional(),
  // The first screen at phone width, for findings about the phone layout as a
  // whole. Missing only when that capture failed.
  phonePreview: z.string().optional(),
  // The same preview with the consent layer hidden — present only when a
  // banner was detected, so the report can show the page rather than the
  // wall wherever that is the honest choice (the vision simulator).
  pagePreviewBehindConsent: z.string().optional(),
  meta: z.object({
    axeVersion: z.string(),
    renderTimeMs: z.number(),
    // Per-phase render timings. The field these come from carries a comment
    // promising that a 79-second render "should be able to say where they
    // went" — measured on every scan, and until now consumed by nothing.
    renderPhaseMs: z.record(z.string(), z.number()).optional(),
    aiReviewTimeMs: z.number(),
    aiReviewStatus: aiReviewStatusSchema,
    // Checks that did not finish on this run. Present so the reader can tell a
    // clean result from an incomplete one — the score only counts what ran.
    incompleteChecks: z.array(z.string()).max(LIMIT.list).optional(),
    // Present only when the Tab walk was cut short (by its cap or the time
    // budget): the stops it did walk, so the report can say "first 400
    // stops" rather than "did not finish" about a walk that ran.
    tabWalkStops: z.number().optional(),
    // Criteria carrying axe results axe could not decide, for the crawl's
    // site-level union. Optional: absent means none, or an older report.
    axeIncomplete: z.array(z.string()).max(LIMIT.list).optional(),
    // Set when the thing checked was a document rather than a web page.
    documentKind: z.literal("pdf").optional(),
    documentPages: z.number().optional(),
    aiReviewErrorKind: aiReviewErrorKindSchema.optional(),
    // How many of the AI review's claims were refused before the report: the
    // page did not bear them out, or the model was not sure. Absent when the
    // review did not run. Never counted in the score.
    aiClaimsDropped: z.number().optional(),
    model: z.string().optional(),
    plainLanguage: plainLanguageMetaSchema.optional(),
    // Accessibility overlays loaded on the page. Absent means none of the
    // known ones was seen, or an older report. A fact about the conditions
    // the page was measured under, like incompleteChecks above: never
    // counted, scored or triaged.
    overlays: z.array(detectedOverlaySchema).max(LIMIT.list).optional(),
  }),
});
export type AccessibilityReport = z.infer<typeof accessibilityReportSchema>;
