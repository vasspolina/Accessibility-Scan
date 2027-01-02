import { logger } from "../utils/logger.js";
import { fingerprintFinding } from "./merge/fingerprint.js";
import { env } from "../config/env.js";
import { withTimeout } from "../utils/timeout.js";
import { assertSafeUrl } from "../middleware/ssrfGuard.js";
import { renderAndScan, captureSelectorsFresh } from "./render/renderPage.js";
import type { AxeRunResult, FreshCaptureResult } from "./render/renderPage.js";
import { extractContext } from "./contextExtraction/extractContext.js";
import { dropUnverifiedAiFindings, pageWords } from "./aiReview/verifyAiFindings.js";
import { reviewPage } from "./aiReview/reviewPage.js";
import { attachAltTextSuggestions } from "./aiReview/suggestAltText.js";
import { attachCodeFixes, pickCodeFixCandidates, suggestCodeFixes } from "./aiReview/suggestCodeFix.js";
import { attachPlainLanguage, rewriteFindings } from "./plainLanguage/rewriteFindings.js";
import {
  axeToFindings,
  aiToFindings,
  mergeFindings,
  dropContradictedConsentClaims,
  dropDuplicateConsentClaims,
  applyAgeEnrichments,
  dropSpeculativeFindings,
  foldAiIntoMeasured,
  dropBannerShadowedAriaHiddenFocus,
  wcagTagsToLabel,
} from "./merge/mergeFindings.js";
import { evaluateTypography } from "./typography/analyzeTypography.js";
import { evaluateMotion } from "./motion/analyzeMotion.js";
import { evaluateMedia } from "./media/analyzeMedia.js";
import { lookUpEmbedCaptions } from "./media/captionTracks.js";
import { evaluateConsentA11y, consentA11yUndecided } from "./consentA11y/evaluateConsentA11y.js";
import { evaluateScreenReaderScript } from "./screenReader/analyzeScreenReader.js";
import { evaluateControlContrast } from "./contrast/analyzeControlContrast.js";
import { evaluateActivation } from "./interaction/analyzeActivation.js";
import { evaluateSchemeContrast } from "./contrast/analyzeSchemeContrast.js";
import { evaluateInteraction } from "./interaction/analyzeInteraction.js";
import { evaluateTiming } from "./interaction/analyzeTiming.js";
import { evaluateKeyboardNav } from "./keyboard/analyzeKeyboard.js";
import { evaluateComponents, formErrorAssociationUndecided } from "./components/analyzeComponents.js";
import { evaluateDialogs } from "./dialog/analyzeDialogs.js";
import { evaluateHoverContent } from "./interaction/hoverContent.js";
import { evaluateInputChange } from "./interaction/inputChange.js";
import { evaluateUnreachableFields } from "./keyboard/unreachableFields.js";
import { evaluateStateContrast } from "./contrast/stateContrast.js";
import { evaluateForcedColors } from "./forcedColors/analyzeForcedColors.js";
import { evaluateReadingOrder } from "./readingOrder/analyzeReadingOrder.js";
import { evaluateReadability } from "./readability/analyzeReadability.js";
import { evaluateReflowHeight } from "./reflowHeight/analyzeReflowHeight.js";
import { evaluatePixelContrast } from "./contrast/pixelContrast.js";
import { evaluateFormErrors, notePanelFindings, panelViolations } from "./interaction/openAndMeasure.js";
import { evaluateMobile } from "./mobile/analyzeMobile.js";
import { evaluateDarkPatterns } from "./darkPatterns/analyzeDarkPatterns.js";
import { evaluateTextResize } from "./textResize/analyzeTextResize.js";
import { validateMarkup } from "./markup/validateMarkup.js";
import { evaluateOverlay } from "./overlay/analyzeOverlay.js";
import { buildManualChecks } from "./manualChecks/buildManualChecks.js";
import { summarizeSeverity, scoreFindings, summarizeCategories } from "./merge/scoring.js";
import { buildConformance } from "./conformance/buildConformance.js";
import { ictBaselineTestOf } from "./conformance/ictBaseline.js";
import { normalizeReportLang } from "./conformance/criteriaText.js";
import { buildWcag22Readiness } from "./conformance/wcag22Readiness.js";
import { checkPdfDocument } from "./documents/checkPdf.js";
import { inventoryDocuments } from "./documents/inventoryDocuments.js";
import { checkLinkedPdfs, documentUndecidedRows, LINKED_PDF_SAMPLE } from "./documents/linkedDocuments.js";
import { downscalePreview } from "./render/downscalePreview.js";
import { withCodeEvidence } from "./evidence/findingEvidence.js";
import { attachElementScreenshots, selectorTargetsOneElement } from "./render/cropThumbnail.js";
import type { AccessibilityFinding, AccessibilityReport } from "../types/report.js";
import type { AuthConfig } from "./auth/authenticate.js";
import { milestoneForPhase, type MilestoneId } from "./progress/milestones.js";

/**
 * Attaches the pictures a human reader needs: a thumbnail per finding, and
 * alt-text suggestions read from the flagged images themselves.
 *
 * Best-effort by construction — every step here degrades to "no picture", and
 * none of it may fail a scan.
 */
async function attachEvidence(
  findings: AccessibilityFinding[],
  renderResult: Awaited<ReturnType<typeof renderAndScan>>,
  includeAiReview: boolean
): Promise<void> {
  await attachElementScreenshots(
    findings,
    renderResult.boundingBoxes,
    renderResult.fullPageScreenshot,
    renderResult.elementScreenshots,
    renderResult.elementBoxes
  );

  // Anything still without a picture gets one more attempt on a fresh page.
  //
  // AI findings are the clearest case — they don't exist until after the
  // render pass has closed its page, and the model writes its own selectors,
  // which almost never match the strings measured during render, so they'd
  // only ever get a thumbnail by coincidence. But the same gap catches the
  // layers evaluated after the page closes: a pop-up with no close button, a
  // consent banner, a dark-pattern claim. Those were reaching the report with
  // nothing to show either.
  //
  // Mobile findings are excluded on purpose. This visit runs at desktop width,
  // and picturing a phone-layout finding in a desktop layout shows the reader
  // something that isn't what was measured.
  const unpictured = findings.filter(
    (f) =>
      !f.elementScreenshot &&
      f.selector &&
      f.selector !== "html" &&
      f.selector !== "body" &&
      !f.ruleId?.startsWith("mobile-")
  );
  if (unpictured.length > 0) {
    // Severity order, because the second visit is capped: if only ten
    // pictures fit, they should be the ten that matter most.
    const rank = { critical: 0, serious: 1, moderate: 2, minor: 3 } as const;
    const byImportance = [...unpictured].sort((a, b) => rank[a.severity] - rank[b.severity]);

    // One selector per rule, because the report shows one picture per rule.
    // The widget groups every occurrence of an issue into a single card and
    // illustrates it with the first, so a page carrying twenty instances of
    // one axe rule could spend the entire capped budget on that one card and
    // leave nine other rules with nothing. Measured on moma.org: eleven
    // findings went unpictured while aria-allowed-role took the slots over
    // and over. Asking for one apiece fits nine more rules into the same
    // number of screenshots.
    //
    // The full list still follows the deduplicated head, so leftover budget
    // goes to the remaining instances rather than being thrown away.
    const seenRule = new Set<string>();
    const oneEach: typeof byImportance = [];
    const rest: typeof byImportance = [];
    for (const f of byImportance) {
      const key = f.ruleId ?? f.selector;
      if (seenRule.has(key)) rest.push(f);
      else {
        seenRule.add(key);
        oneEach.push(f);
      }
    }
    // A dark pattern is, by definition, something you can see. The whole
    // banner is the evidence: one prominent "Accept all" and no refusal
    // beside it is a claim the reader can check at a glance and can barely
    // check any other way. The height guard exists to stop a picture of a
    // whole page section standing in for a component, and it was rejecting
    // these — a consent banner's selector ends in a bare div and a banner is
    // taller than a control, so it failed both tests.
    //
    // Measured on bundesregierung.de: the missing-refusal finding arrived
    // with no picture and a note explaining that photographing a region
    // would not show which part was at fault. For this finding the region is
    // the part at fault.
    // Where the consent banner lives in a third-party frame, say so, or the
    // second visit resolves its path against the host document and photographs
    // whatever happens to sit there.
    const banner = renderResult.darkPatternSignals.consentBanner;
    // Everything measured inside a frame — axe findings from the consent
    // frame audit, and the banner findings themselves.
    const frameForSelector: Record<string, string> = { ...renderResult.frameSelectors };
    if (banner?.frameUrl) {
      for (const f of unpictured) {
        if (f.ruleId?.startsWith("dark-consent-")) frameForSelector[f.selector] = originOfUrl(banner.frameUrl);
      }
    }
    const shots = await captureSelectorsFresh(
      renderResult.finalUrl,
      [...oneEach, ...rest].map((f) => f.selector),
      worthPicturingWhole(unpictured),
      frameForSelector
    );
    for (const finding of unpictured) {
      const shot = shots.shots[finding.selector];
      if (shot) {
        finding.elementScreenshot = shot;
        const box = shots.boxes?.[finding.selector];
        if (box) finding.elementBox = box;
        const shows = shots.shows?.[finding.selector];
        if (shows) finding.pictureShows = shows;
        continue;
      }
      // No picture, and the page told us why. Nearly always this is correct
      // behaviour being reported honestly rather than a failure: a skip link
      // sits off-screen until it takes focus, a search panel has no size
      // until it opens. Without the note the reader is left with a finding
      // and nothing to identify it by.
      const why = shots.unpicturable[finding.selector];
      if (why) {
        finding.pictureNote = UNPICTURABLE_NOTES[why];
        finding.pictureReason = why;
      }
      if (finding.pictureNote && frameForSelector[finding.selector]) {
        finding.pictureFrame = frameForSelector[finding.selector];
        finding.pictureNote =
          finding.pictureNote.replace(" The technical details for this finding identify the exact element.", "") +
          ` This element is inside the consent frame from ${frameForSelector[finding.selector]}, so the selector in the technical details is a path within that frame rather than within your own page.`;
      }
    }
  }

  // Runs last: it needs each flagged image's captured thumbnail to suggest alt
  // text from what the image actually shows.
  await attachAltTextSuggestions(findings, includeAiReview, renderResult.readability.lang);
}

/**
 * The reader's explanation for every way a capture can decline.
 *
 * A Record over the reason union, on purpose: when the capture pass grows a
 * new way of not producing a picture, this fails to compile until the reader
 * is told what it means. The bare card — a finding with no picture and no
 * reason — has been rediscovered three separate times in this project's
 * history; this is the arrangement under which it cannot come back quietly.
 */
const UNPICTURABLE_NOTES: Record<
  NonNullable<FreshCaptureResult["unpicturable"][string]>,
  string
> = {
  hidden:
    "No picture: this element was hidden when we scanned, for example inside a closed menu. The technical details for this finding identify the exact element.",
  offscreen:
    "No picture: this sits off the edge of the screen until the keyboard reaches it or a slider brings it into view.",
  "no-usable-image":
    "No picture: the photograph came out blank, or something covered the element. The technical details for this finding identify the exact element.",
  "too-large":
    "No picture: this covers a whole region of the page, not one component. The technical details for this finding identify the exact element.",
  missing:
    "No picture: this element was no longer on the page when the pictures were taken.",
  "not-attempted":
    "No picture: the scan reached its limit of pictures before this one. The technical details for this finding identify the exact element.",
  unreachable:
    "No picture: this element couldn't be found again on the return visit.",
};

function originOfUrl(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
}

/**
 * Which selectors may be photographed whole, ignoring the height guard.
 *
 * A dark pattern is, by definition, something you can see. The whole banner
 * is the evidence: one prominent "Accept all" with no refusal beside it is a
 * claim the reader can check at a glance and can barely check any other way.
 *
 * The height guard exists to stop a picture of an entire page section standing
 * in for a component, and it was rejecting exactly these — a consent banner's
 * selector ends in a bare div, and a banner is taller than a control, so it
 * failed both tests. Measured on bundesregierung.de, where the missing-refusal
 * finding arrived with no picture and a note explaining that photographing a
 * region would not show which part was at fault. For this finding, the region
 * is the part at fault.
 */
export function worthPicturingWhole(
  findings: readonly AccessibilityFinding[]
): (selector: string) => boolean {
  const whole = new Set(
    findings.filter((f) => f.category === "dark-pattern").map((f) => f.selector)
  );
  return (selector) => whole.has(selector) || selectorTargetsOneElement(selector);
}

/**
 * axe's undecided checks, one row per rule.
 *
 * Rolled up by rule rather than listed per element because the reader's next
 * move is the same for all of them: look at the text over that photograph and
 * judge it. Ninety-five separate rows would bury the report; one row saying
 * ninety-five places tells them the size of the job.
 *
 * frame-tested is dropped. It means axe could not reach into an iframe to test
 * it, which is a fact about the scan and not about the page — and it is
 * usually a third-party embed the owner cannot change anyway.
 */
export function summariseUndecided(axe: AxeRunResult): AccessibilityReport["undecidedChecks"] {
  const rows = (axe.incomplete ?? [])
    .filter((r) => r.id !== "frame-tested" && r.nodes.length > 0)
    .map((r) => ({
      ruleId: r.id,
      count: r.nodes.length,
      help: r.help,
      helpUrl: r.helpUrl,
    }))
    .sort((a, b) => b.count - a.count);
  return rows.length > 0 ? rows : undefined;
}

/* Axe rules whose fault one of our own probes also proves, keyed by the
   probe's ruleId. When both fire, the axe row goes: same fault, and ours
   carries the plain language and the fix. The axe row survives whenever our
   probe did not fire — this is an echo filter, not a disable list. */
const AXE_ECHOES: Record<string, string> = {
  "timing-meta-refresh": "meta-refresh",
  // Positive tabindex: our card names the cause and the measured jumps;
  // axe's names each attribute. Same fault.
  "keyboard-positive-tabindex": "tabindex",
  // The walk ran and the order held. axe's row for the same attribute is
  // filed under 2.4.3, so leaving it failed a criterion the walk had just
  // found nothing against.
  "keyboard-positive-tabindex-advisory": "tabindex",
};

/* axe's landmark-unique covers every kind of landmark and our nav card only
   the menus, so this echo is matched on the element: an unnamed second
   <aside> keeps its axe row. */
const isNavEcho = (f: AccessibilityFinding) =>
  f.ruleId === "landmark-unique" && /^<nav\b|^<[^>]*\brole="navigation"/i.test(f.elementSnippet ?? "");

export function dropAxeEchoes(findings: AccessibilityFinding[]): AccessibilityFinding[] {
  const present = new Set(findings.map((f) => f.ruleId));
  const drop = new Set(
    Object.entries(AXE_ECHOES)
      .filter(([ours]) => present.has(ours))
      .map(([, axeRule]) => axeRule)
  );
  const menusCarded = present.has("component-nav-labels");
  if (!drop.size && !menusCarded) return findings;
  return findings.filter((f) => !drop.has(f.ruleId ?? "") && !(menusCarded && isNavEcho(f)));
}

/**
 * Criteria carrying at least one axe result axe could not decide.
 *
 * Same source as summariseUndecided, and the same frame-tested exclusion: that
 * one is a fact about the scan reaching an iframe, not about the page, so it
 * must not turn a criterion into "not measured".
 */
export function axeIncompleteCriteria(axe: AxeRunResult, contrastOpenElsewhere = false): string[] {
  const ids = new Set<string>(contrastOpenElsewhere ? ["1.4.3"] : []);
  for (const r of axe.incomplete ?? []) {
    if (r.id === "frame-tested" || r.nodes.length === 0) continue;
    const label = wcagTagsToLabel(r.tags ?? []);
    // wcagTagsToLabel returns prose when a rule carries no numbered tag;
    // normalizeCriterionId downstream drops anything that is not an id.
    if (/^\d+\.\d+\.\d+$/.test(label)) ids.add(label);
  }
  return [...ids];
}

/**
 * Axe's undecided rows and our own, in one list, biggest first.
 *
 * Kept sorted the same way the axe-only list already was, so a page whose
 * largest open question is its videos leads with them rather than filing
 * them under whatever axe happened to return last.
 */
export function mergeUndecided(
  fromAxe: AccessibilityReport["undecidedChecks"],
  extra: Array<NonNullable<AccessibilityReport["undecidedChecks"]>[number]>
): AccessibilityReport["undecidedChecks"] {
  // One video, one open question. axe's video-caption incomplete and our
  // media-video-captions row ask the reader the same thing about the same
  // element; the axe row yields to the one written in this report's words.
  const ourRules = new Set(extra.map((r) => r.ruleId));
  const axeRows = (fromAxe ?? []).filter(
    (r) => !(r.ruleId === "video-caption" && ourRules.has("media-video-captions"))
  );
  const rows = [...axeRows, ...extra].sort((a, b) => b.count - a.count);
  return rows.length > 0 ? rows : undefined;
}

/**
 * The full single-URL scan: render + all deterministic finding layers +
 * optional AI review, merged into one AccessibilityReport. Extracted from
 * routes/scan.ts so the crawler (routes/audit.ts) runs the identical
 * pipeline per page. Assumes the URL has already passed assertSafeUrl (the
 * caller does that so it can surface UnsafeUrlError distinctly); it re-runs
 * the guard defensively for callers that pass a crawl-discovered URL.
 *
 * Throws on render failure (RebindingDetectedError, SiteBlockedError, or a
 * generic render error) — the caller decides how to present those.
 */
/**
 * Whether this address is a document rather than a page.
 *
 * Path-based rather than a HEAD request on every scan: a content-type check
 * would cost a round trip on every ordinary page to catch the rare PDF served
 * without the extension, and the extension is right nearly always.
 */
function looksLikePdf(url: URL): boolean {
  return /\.pdf$/i.test(url.pathname);
}

/**
 * A report for a document rather than a page.
 *
 * Shares the report shape so the widget renders it with no special casing, but
 * deliberately carries no conformance checklist: most of the 50 criteria are
 * about pages and marking them "nothing found" against a PDF would imply a
 * breadth of checking that did not happen. The findings and the score are real.
 */
async function documentReport(url: URL, trustPrivateHosts: boolean): Promise<AccessibilityReport> {
  // Guarded hop by hop, as a linked PDF is. Without the guard the download
  // followed redirects on its own, so a public x.pdf answering 302 to an
  // internal address had the server request that address.
  const result = await checkPdfDocument(
    url.toString(),
    trustPrivateHosts ? {} : { guard: (hop) => assertSafeUrl(hop) }
  );
  const summary = summarizeSeverity(result.findings);
  return {
    url: url.toString(),
    scannedAt: new Date().toISOString(),
    score: scoreFindings(result.findings),
    summary,
    categorySummary: summarizeCategories(result.findings),
    findings: result.findings,
    meta: {
      axeVersion: "n/a",
      renderTimeMs: 0,
      aiReviewTimeMs: 0,
      aiReviewStatus: "disabled_by_request",
      documentKind: "pdf",
      documentPages: result.pageCount,
    },
  };
}

export async function scanUrlToReport(
  rawUrl: string,
  includeAiReview: boolean,
  // Optional sign-in for pages behind a login. Passed straight through to the
  // render call so the session lives and dies with that throwaway browser
  // context — credentials are never stored, logged, or sent to the AI layer.
  auth?: AuthConfig,
  // Thumbnails, and the alt-text suggestions that read them, are for a report
  // a person looks at. A crawl aggregates findings into counts and conformance
  // and returns no screenshots at all, so for a crawl this is pure cost:
  // cropping per finding, a second page visit, and one AI call per page, all
  // of it discarded. Off by default for callers that say so.
  captureEvidence = true,
  // The report's language. Applied to the conformance checklist here rather
  // than at render time because the checklist travels — report, email and
  // PDF all carry it, and a translation applied last would leave two of the
  // three in English.
  language?: string,
  /* Skips the private-address guard. ONLY the CLI passes this, and the
     reason it may is that the guard exists against a confused deputy: over
     HTTP a stranger names a URL and the SERVER fetches it, so localhost and
     the private ranges must be refused. A CLI has no stranger — the person
     typing the URL owns the machine doing the fetching, exactly like curl —
     and refusing them localhost would block the PR previews and VPN-side
     staging hosts that are the only reason to run a scan locally. Never
     reachable from routes/scan.ts or routes/audit.ts. */
  trustPrivateHosts = false,
  /* The scan's narration, one call per milestone the reader can watch —
     see services/progress/milestones.ts for the list and the mapping from
     the render's internal phase names. Progress only: it changes nothing
     about the scan, and a missing listener costs nothing. */
  onMilestone?: (id: MilestoneId) => void,
  /* Whether a sample of the PDFs the page links to is opened and checked.
     The documents are counted either way. A site audit counts and opens
     none: see the measurement beside AUDIT_BUDGET_MS in routes/audit.ts. */
  linkedPdfs: "open-sample" | "count-for-site-audit" = "open-sample"
): Promise<AccessibilityReport> {
  const safeUrl = trustPrivateHosts ? new URL(rawUrl) : await assertSafeUrl(rawUrl);

  // A PDF is not a page. Rendering one in Chromium and running axe over the
  // viewer produced "Couldn't load or scan the page", which told the reader
  // nothing about a document the accessibility rules very much cover.
  if (looksLikePdf(safeUrl)) return documentReport(safeUrl, trustPrivateHosts);

  // The budget goes in rather than around: applied here it would have been
  // running while the request waited for a free scanner, so a page that
  // rendered perfectly well inside its allowance still got reported as too
  // slow. See withPage.
  const renderResult = await renderAndScan(
    safeUrl.toString(),
    auth,
    // The page load is allowed RENDER_TIMEOUT_MS on its own, so the total has
    // to be that plus room for everything after it — otherwise a slow load
    // eats the whole allowance and the render fails with every finding
    // already in hand.
    //
    // It was RENDER_TIMEOUT_MS + 5s, which meant a page taking the full forty
    // seconds to load left five for axe, screenshots, the keyboard walk and
    // the mobile pass combined. moma.org failed at forty-six seconds twice in
    // a row on the deployed service while taking eight locally: the same page
    // that renders comfortably here is four or five times slower on a shared
    // CPU, and it was the arithmetic rather than the page that ran out.
    //
    // Signing in costs a page load of its own before the scan starts.
    // A captured session (a site audit's) is loaded with the context and
    // costs nothing.
    env.RENDER_TIMEOUT_MS + (auth && auth.kind !== "session" ? 55_000 : 35_000)
  ,
    trustPrivateHosts,
    // The render speaks phase names; the narration speaks milestones. The
    // map is many-to-one and the registry de-duplicates, so crossing back
    // into a phase family says nothing new.
    onMilestone ? (phase) => {
      const id = milestoneForPhase(phase);
      if (id) onMilestone(id);
    } : undefined);

  // What the page links to, and a look inside the first PDFs among them.
  // Started here and collected at the end, so it runs beside the AI review
  // and the probes below instead of after them. It resolves always and
  // touches nothing the score is built from: see linkedDocuments.ts.
  const linkedDocumentsPromise = checkLinkedPdfs(
    inventoryDocuments(
      renderResult.domSignals.pageLinks,
      renderResult.finalUrl,
      renderResult.domSignals.pageLinksNotRead
    ),
    {
      limit: LINKED_PDF_SAMPLE,
      // The same guard as the scanned address, on every address the page
      // names and every redirect those answer with. The CLI's local trust
      // lifts it for the same reason it lifts it for the page.
      guard: trustPrivateHosts ? undefined : assertSafeUrl,
      // A signed-in scan sees links the document fetch cannot follow: it
      // carries no session, on purpose. Asking anyway would report every
      // one of them as a file that will not open, which is not what is true.
      skip: auth ? "behind-login" : linkedPdfs === "count-for-site-audit" ? "site-audit" : undefined,
    }
  );

  const context = extractContext(safeUrl.toString(), renderResult);
  // Started but deliberately not awaited yet: the AI review is the single
  // longest step (~20s), and none of the deterministic layers below depend on
  // it. Letting it run while we evaluate them and validate the markup takes
  // its cost off the critical path instead of adding to it.
  const aiReviewPromise = reviewPage(context, renderResult.screenshotBase64, includeAiReview);

  const automatedFindings = axeToFindings(renderResult.axe);
  // The plain-language rewrite needs only axe's findings, so it starts now
  // and runs beside the AI review and the probes below. It is an AI layer,
  // so the reader's "AI review off" switches it off too; and it runs only
  // where the deployer set PLAIN_LANGUAGE_IN_SCANS (by default the model
  // is the pilot's alone).
  const reportLang = normalizeReportLang(language);
  const plainPromise = rewriteFindings(automatedFindings, reportLang, includeAiReview);
  const deterministic: AccessibilityFinding[] = [];
  deterministic.push(...evaluateTypography(renderResult.typographyBlocks));
  deterministic.push(
    ...evaluateMotion(
      renderResult.domSignals.animatedElements,
      renderResult.domSignals.respectsReducedMotion,
      new Set(automatedFindings.map((f) => f.ruleId).filter((r): r is string => Boolean(r))),
      renderResult.userPreferences
    )
  );
  deterministic.push(...evaluateTiming(renderResult.domSignals));
  deterministic.push(...evaluateKeyboardNav(renderResult.keyboardNav, renderResult.dialogKeyboard));
  deterministic.push(...evaluateComponents(renderResult.domSignals));
  deterministic.push(...evaluateDialogs(renderResult.domSignals.dialogs, renderResult.dialogKeyboard, renderResult.dialogOpeners ?? []));
  deterministic.push(...evaluateHoverContent(renderResult.hoverContent));
  deterministic.push(...evaluateInputChange(renderResult.inputChange));
  deterministic.push(...evaluateUnreachableFields(renderResult.unreachableFields));
  deterministic.push(...evaluateStateContrast(renderResult.stateContrast, renderResult.axe));
  deterministic.push(
    ...evaluateForcedColors(renderResult.keyboardNav.stops, renderResult.userPreferences)
  );
  deterministic.push(...evaluateReadingOrder(renderResult.readingOrder));
  deterministic.push(...evaluateReadability(renderResult.readability));
  deterministic.push(...evaluateMobile(renderResult.mobileSignals));
  deterministic.push(...evaluateReflowHeight(renderResult.reflowHeight));
  deterministic.push(...evaluatePixelContrast(renderResult.pixelContrast));
  // What axe found inside menus, accordions and tabs once they were opened,
  // each saying which control opens it; and what the empty-submit test of
  // the forms proved (services/interaction/openAndMeasure.ts).
  const opened = panelViolations(renderResult.openedPanels);
  // Less what the load-time run already reported on the same element: axe
  // runs some rules on hidden content, so a fault inside a closed menu was
  // carded at load and again once the menu was opened, with one fingerprint
  // and twice the penalty.
  const seenAtLoad = new Set(automatedFindings.map((f) => `${f.ruleId}|${f.selector}`));
  deterministic.push(
    ...notePanelFindings(axeToFindings(opened.axe as AxeRunResult), opened.foundIn).filter(
      (f) => !seenAtLoad.has(`${f.ruleId}|${f.selector}`)
    )
  );
  const formErrors = evaluateFormErrors(renderResult.formErrors);
  deterministic.push(...formErrors.findings);
  // Asked of YouTube and Vimeo now and awaited when the report is built, so
  // the lookups run beside the AI review instead of after it. Never throws:
  // an unanswered lookup is "unknown" and the embed stays undecided.
  const embedCaptionsLookup = lookUpEmbedCaptions(renderResult.domSignals.mediaEmbeds);
  deterministic.push(...evaluateDarkPatterns(renderResult.darkPatternSignals));
  // The consent banner's screen-reader mechanics — a separate layer from the
  // dark-pattern checks on the same banner: those judge the fairness of the
  // choice, this judges whether a screen reader user can perceive and
  // operate the layer at all.
  deterministic.push(...evaluateConsentA11y(renderResult.darkPatternSignals));
  // Names that exist and help nobody — filename alts, "click here", "×".
  // Detected since the screen-reader preview landed, findings only now.
  deterministic.push(...evaluateScreenReaderScript(renderResult.screenReaderNames));
  // Faint control borders — the 1.4.11 subject the row always claimed.
  deterministic.push(...evaluateControlContrast(renderResult.controlBoundaries));
  // What actually happened when disclosure controls were pressed.
  deterministic.push(...evaluateActivation(renderResult.activation));
  // Contrast in the states the main axe run never sees.
  deterministic.push(
    ...evaluateSchemeContrast({
      light: renderResult.axe,
      dark: renderResult.darkContrast,
      mobile: renderResult.mobileContrast,
    })
  );
  deterministic.push(...evaluateTextResize(renderResult.textResizeSignals));
  deterministic.push(...(await validateMarkup(renderResult.finalUrl, trustPrivateHosts)));

  // The AI fixes need only the measured findings and their snippets, all of
  // which exist now, so they run beside the page review that is still in
  // flight and cost no extra wall-clock time. Same switch as the review.
  const codeFixPromise = suggestCodeFixes(
    pickCodeFixCandidates([...automatedFindings, ...deterministic]),
    includeAiReview,
    reportLang
  );

  // Everything above ran while the AI review was in flight; collect it now.
  // The render is done; if the AI layer is still thinking, that wait is
  // now the visible activity.
  if (includeAiReview) onMilestone?.("ai-review");
  const aiReview = await aiReviewPromise;
  onMilestone?.("report");
  // The model is told that matching accept/reject buttons are correct, and it
  // has still claimed the opposite. Where the page was measured, the
  // measurement decides.
  //
  // Then anything the model was not sure of. Its own confidence rating was
  // being carried into the report and never read, so a guess and a certainty
  // printed identically.
  //
  // And where a deterministic rule already proved the same consent problem,
  // the model's retelling of it goes: two cards for one fault inflate the
  // count the score is built on, and the measured one carries the picture.
  //
  // Last, an AI card that retells a measured finding on the same element
  // folds into that card as its supporting note: one repair, one card.
  //
  // Before any of that, each claim is held to the page: its element, the kind
  // of element, the words it quotes, and whether what it calls missing was
  // measured there (aiReview/verifyAiFindings.ts).
  const verified = dropUnverifiedAiFindings(
    aiToFindings(aiReview.findings),
    context,
    pageWords(
      context,
      renderResult.ariaSnapshot,
      renderResult.domSignals,
      renderResult.typographyBlocks,
      renderResult.screenReaderScript,
      renderResult.darkPatternSignals
    ),
    renderResult
  );
  if (verified.dropped.length > 0) logger.info({ dropped: verified.dropped }, "AI findings the page did not bear out");
  const believed = dropSpeculativeFindings(
    dropContradictedConsentClaims(verified.kept, renderResult.darkPatternSignals.consentBanner)
  );
  // Refused, not repeated: a claim that only retells a measured fault goes
  // too, in the next step, and is not counted here.
  const aiClaimsDropped = aiReview.findings.length - believed.length;
  const aiFindings = foldAiIntoMeasured(
    dropDuplicateConsentClaims(believed, deterministic),
    [...automatedFindings, ...deterministic]
  );
  const merged = mergeFindings(automatedFindings, aiFindings);
  merged.push(...deterministic);
  // One fault, one card — applied to the COMPLETE list, now that
  // consent-blocks-reader is actually in it. And where axe and one of our
  // own probes prove the same fault, the echo yields to the card written in
  // this report's voice: a meta refresh produced axe's meta-refresh at
  // critical and our timing-meta-refresh at serious, two cards and a double
  // score penalty for one tag.
  const findings = dropAxeEchoes(dropBannerShadowedAriaHiddenFocus(merged));
  // Age-inclusive notes attach to the measured findings they describe, after
  // everything that could still drop or reorder a finding has run.
  const ageStats = applyAgeEnrichments(findings, aiReview.enrichments);
  if (aiReview.status === "completed") {
    // Received-vs-attached is the observability this layer shipped without:
    // its first live runs produced zero notes and nothing said whether the
    // model wrote none or every note failed to attach.
    logger.info(ageStats, "age enrichments");
  }

  const codeFixes = await codeFixPromise;
  const codeFixesAttached = attachCodeFixes(findings, codeFixes);
  if (codeFixes.size > 0) logger.info({ received: codeFixes.size, attached: codeFixesAttached }, "code fixes attached");

  const plainRewrite = await plainPromise;
  attachPlainLanguage(findings, plainRewrite, reportLang);

  if (captureEvidence) {
    await attachEvidence(findings, renderResult, includeAiReview);
  }

  // The summary counts everything, because it is the triage list under the
  // gauge and has to agree with the findings actually shown.
  const summary = summarizeSeverity(findings);
  // The score counts Level A and AA only.
  //
  // This report measures WCAG 2.1 A/AA — it says so above the conformance
  // checklist, and that is the bar EN 301 549 and the accessibility statement
  // are written against. Penalising the headline number for AAA findings meant
  // marking a site down against a standard it was never being held to. Target
  // size is the case in point: fifteen AAA findings on one page, moderate
  // severity, enough on their own to exhaust the entire moderate penalty cap.
  //
  // AAA findings stay in the report and in the triage counts. They are good
  // advice and WCAG 2.2 makes several of them requirements. They simply do not
  // move a number that claims to describe A/AA conformance — see scoreFindings.
  const score = scoreFindings(findings);
  const categorySummary = summarizeCategories(findings);
  const conformance = buildConformance(findings, {
    aiRan: aiReview.status === "completed",
    lang: normalizeReportLang(language),
    // The two evidence-quality signals the conformance table used to ignore.
    // Without them a probe that threw and a page with nothing wrong produced
    // the same row, which is the overclaim buildConformance exists to refuse.
    incompleteChecks: renderResult.incompleteChecks,
    axeIncompleteCriteria: axeIncompleteCriteria(renderResult.axe, renderResult.contrastOpenElsewhere),
  });
  const wcag22 = buildWcag22Readiness(findings, {
    incompleteChecks: renderResult.incompleteChecks,
    lang: normalizeReportLang(language),
  });
  const embedCaptions = await embedCaptionsLookup;

  // Collected after the score on purpose: nothing below this line can move
  // it. The documents go on the report beside the findings, never among them.
  const documents = await linkedDocumentsPromise;

  // The checks a person makes by hand, written from what this scan saw.
  // Built here, after the score, for the same reason as the documents: it
  // reads the findings (so an image the report already states a fault for
  // is not also asked about) and nothing it returns can move a number.
  const manualChecks = buildManualChecks({
    url: renderResult.finalUrl,
    dom: renderResult.domSignals,
    keyboard: renderResult.keyboardNav,
    formErrors: renderResult.formErrors,
    embedCaptions,
    dialogsProbed: renderResult.dialogKeyboard.length,
    disclosuresPressed: renderResult.activation?.results.length,
    hoverContent: renderResult.hoverContent,
    dialogOpeners: renderResult.dialogOpeners,
    structure: renderResult.structure,
    languageBlocks: renderResult.languageBlocks,
    captchas: renderResult.captchas,
    statedFaults: findings.reduce((by, f) => {
      if (f.category !== "accessibility" || !f.wcagCriterion) return by;
      return by.set(f.selector, (by.get(f.selector) ?? new Set<string>()).add(f.wcagCriterion));
    }, new Map<string, Set<string>>()),
  });

  return {
    url: safeUrl.toString(),
    scannedAt: new Date().toISOString(),
    score,
    summary,
    categorySummary,
    findings: withCodeEvidence(findings).map((f) => {
      const ictBaseline = ictBaselineTestOf(f);
      return { ...f, fingerprint: fingerprintFinding(f), ...(ictBaseline ? { ictBaseline } : {}) };
    }),
    ...(manualChecks.length > 0 ? { manualChecks } : {}),
    ...(documents.total > 0 ? { documents } : {}),
    screenReaderScript: renderResult.screenReaderScript,
    conformance,
    wcag22,
    // Only used by the crawler, which compares it across pages.
    navigation: renderResult.domSignals.navigation,
    // Media joins axe's own undecided rows rather than forming a section of
    // its own: to the reader they are the same kind of thing — something the
    // checker found and will not rule on — and a second list of them would
    // only ask where to look.
    undecidedChecks: mergeUndecided(
      summariseUndecided(renderResult.axe),
      [
        ...consentA11yUndecided(renderResult.darkPatternSignals),
        ...formErrorAssociationUndecided(renderResult.domSignals.forms),
        ...formErrors.undecided,
        ...evaluateMedia(renderResult.domSignals.mediaElements, renderResult.domSignals.mediaEmbeds, embedCaptions),
        ...evaluateInteraction(renderResult.domSignals.listeners, {
          liveRegions: renderResult.domSignals.liveRegions,
          hasControls:
            renderResult.domSignals.interactiveElements.length > 0 ||
            renderResult.domSignals.forms.length > 0,
          orientationLock: renderResult.domSignals.orientationLock,
          titleTooltips: renderResult.domSignals.titleTooltips,
          unmarkedScripts: renderResult.domSignals.unmarkedScripts,
        }),
        // The linked documents, as the same kind of thing: something the
        // scan saw and a person has to take from here.
        ...documentUndecidedRows(documents),
      ]
    ),
    pagePreview:
      (await downscalePreview(renderResult.previewShot?.toString("base64") ?? "")) ??
      (await downscalePreview(renderResult.screenshotBase64)),
    phonePreview: await downscalePreview(renderResult.phoneShot?.toString("base64") ?? ""),
    pagePreviewBehindConsent: renderResult.screenshotBehindConsentBase64
      ? await downscalePreview(renderResult.screenshotBehindConsentBase64)
      : undefined,
    meta: {
      axeVersion: renderResult.axe.testEngine?.version ?? "unknown",
      renderTimeMs: renderResult.renderTimeMs,
      renderPhaseMs: renderResult.phaseMs,
      aiReviewTimeMs: aiReview.aiReviewTimeMs,
      aiReviewStatus: aiReview.status,
      incompleteChecks: renderResult.incompleteChecks.length
        ? renderResult.incompleteChecks
        : undefined,
      tabWalkStops: renderResult.keyboardNav.truncated ? renderResult.keyboardNav.stops.length : undefined,
      // The per-page axe incompletes, so a crawl can union them into ITS
      // conformance table. The re-audit found the site-level table printing
      // "Nothing found" on criteria axe could not decide, while the per-page
      // disclosure never left the server.
      axeIncomplete: (() => {
        const ids = axeIncompleteCriteria(renderResult.axe, renderResult.contrastOpenElsewhere);
        return ids.length ? ids : undefined;
      })(),
      aiReviewErrorKind: aiReview.errorKind,
      aiClaimsDropped: aiReview.status === "completed" ? aiClaimsDropped : undefined,
      model: aiReview.model,
      plainLanguage: plainRewrite.meta,
      // Evaluated here, in the return, and nowhere above: by this line the
      // score, the severity and category counts and the conformance table
      // are already computed from `findings`, and this never joins them.
      // See analyzeOverlay.ts for why it is a statement and not a finding.
      overlays: (() => {
        const overlays = evaluateOverlay(renderResult.domSignals.overlay);
        return overlays.length ? overlays : undefined;
      })(),
    },
  };
}
