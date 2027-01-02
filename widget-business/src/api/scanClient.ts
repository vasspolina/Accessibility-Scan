import { getApiKey } from "../lib/apiKey";
import { getLang } from "../lib/i18n";
import { failureText } from "../lib/failureText";
import { t, tf } from "../lib/strings";

export type Severity = "critical" | "serious" | "moderate" | "minor";
export type FindingSource = "automated" | "ai-review";
export type FindingCategory = "accessibility" | "design-clarity" | "dark-pattern";
export type WcagLevel = "A" | "AA" | "AAA";
export type AiReviewStatus =
  | "completed"
  | "skipped_no_key"
  | "skipped_timeout"
  | "skipped_error"
  | "disabled_by_request";

export type TriageState = "open" | "ignored" | "false-positive" | "fixed";

export interface AccessibilityFinding {
  id: string;
  source: FindingSource;
  severity: Severity;
  category: FindingCategory;
  wcagCriterion?: string;
  wcagLevel?: WcagLevel;
  selector: string;
  elementSnippet?: string;
  // A colour that would pass, for a contrast failure. Same hue, enough
  // lightness to clear the bar.
  suggestedColour?: {
    from: string;
    to: string;
    background: string;
    ratio: number;
    required: number;
  };
  // Short headline; AI findings supply their own. Falls back to description.
  title?: string;
  description: string;
  suggestedFix: string;
  ruleId?: string;
  // The finding's identity across scans — minted on the server.
  fingerprint?: string;
  /** The US federal test this fails, as "6.A". Set on the server. */
  ictBaseline?: string;
  // What the site's owner decided about this finding, for a signed-in scan.
  triage?: { state: TriageState; note: string | null; decidedBy: string; decidedAt: string };
  // Link to the official explanation of the rule (axe help page or W3C
  // guidance), shown as a "Learn more" link.
  helpUrl?: string;
  confidence?: "high" | "medium" | "low";
  // What the check read off this element: for contrast the ratio, the two
  // colours and the text size; for other rule checks the checks that failed.
  measured?: string[];
  // The part of elementSnippet the fault sits in (mark, a substring of it)
  // and a sentence on what is wrong there. Written on the server in English.
  codeNotes?: { mark: string; note: string }[];
  // The fault in two or three words, for the label on the picture.
  pin?: string;
  // Base64 JPEG (no data: prefix) — a cropped screenshot of the flagged
  // element, when the backend could locate and capture it.
  elementScreenshot?: string;
  // Where the flagged element sits inside that thumbnail, as fractions (0..1)
  // of its width and height. Present only when the thumbnail is a padded crop.
  elementBox?: { x: number; y: number; width: number; height: number };
  pictureNote?: string;
  // The same note as data, so it can be worded in the reader's language.
  // Absent on reports saved before it was sent.
  pictureReason?: "hidden" | "offscreen" | "missing" | "too-large" | "no-usable-image" | "not-attempted" | "unreachable";
  pictureFrame?: string;
  // What the picture shows when it is not simply the element: the part of
  // the page a hidden one is folded into, a skip link with the keyboard on
  // it, the top of a region, or the screen with something lying over it.
  pictureShows?: "container" | "focused" | "top" | "covered";
  // One sentence from the age-inclusive review, shown as its own line.
  ageNote?: string;
  // The AI review's words on this same fault, folded in on the server.
  aiSupport?: string;
  // AI-suggested alt text for an image that's missing one. A non-empty
  // string is ready-to-use alt text; an empty string means the image looks
  // decorative and should get alt=""; undefined means none was generated.
  suggestedAltText?: string;
  // The AI fix: the element's captured markup with the fault corrected.
  // Absent when the AI layer did not run or declined this element.
  suggestedCode?: { before: string; after: string; note?: string; model: string };
  // The self-hosted model's plain-language wording of an axe finding. Words
  // only: severity, criterion and score are measured, never the model's.
  plain?: { title: string; explanation: string; fix: string; model: string; lang: string };
}

// One announcement in the screen-reader preview. An approximation of what a
// screen reader says at this point in the page, not a recording of a specific
// product — see the backend's analyzeScreenReader.ts.
export interface ScreenReaderLine {
  text: string;
  kind:
    | "landmark"
    | "heading"
    | "link"
    | "button"
    | "image"
    | "field"
    | "list"
    | "table"
    | "frame"
    | "text";
  selector: string;
  // Present when this announcement reveals a problem worth highlighting.
  issue?: string;
}

export interface ScreenReaderScript {
  lines: ScreenReaderLine[];
  truncated: boolean;
}

// WCAG 2.1 A/AA conformance, criterion by criterion. Deliberately has no
// "pass" status — a scan evidences failures, never conformance.
export interface CriterionResult {
  id: string;
  name: string;
  level: "A" | "AA";
  coverage: "automated" | "partial" | "manual";
  plain: string;
  failing: string;
  status: "failed" | "no-issues-found" | "needs-review" | "not-measured";
  findingCount: number;
  // Present only on "not-measured": which checks were meant to decide this
  // row and did not finish, in the report's own words.
  notMeasured?: string[];
}

export interface ConformanceSummary {
  standard: string;
  failed: number;
  noIssuesFound: number;
  needsReview: number;
  // Criteria whose deciding check did not run or did not finish. Optional
  // because reports written before this field existed are still loadable
  // from history.
  notMeasured?: number;
  total: number;
  failedByLevel: { A: number; AA: number };
  criteria: CriterionResult[];
}

// What changes when EN 301 549 v4.1.1, which adopts WCAG 2.2, is cited in
// the Official Journal (not yet, as of 18 December 2026). Separate from ConformanceSummary
// because these are not requirements yet, and reporting them as failures
// would claim a duty that does not exist.
export interface Wcag22Criterion {
  id: string;
  name: string;
  level: "A" | "AA";
  coverage: "automated" | "manual";
  plain: string;
  failing: string;
  whyManual?: string;
  status: "already-failing" | "no-issues-found" | "needs-review" | "not-measured";
  findingCount: number;
}

export interface Wcag22Readiness {
  standard: string;
  expectedFrom: string;
  criteria: Wcag22Criterion[];
  alreadyFailing: number;
  needsReview: number;
  total: number;
  parsingNoLongerCounts: boolean;
}

/** A person's recorded decision on a criterion the scan could not settle.
 *  Sent only when the scan was made with an API key — see the backend's
 *  reportVerdictSchema. */
export interface RecordedVerdict {
  criterion: string;
  status: "supports" | "partially-supports" | "does-not-support" | "not-applicable" | "unresolved";
  note: string | null;
  decidedBy: string;
  decidedAt: string;
}

export interface AccessibilityReport {
  // Absent for an anonymous scan, and for a site nobody has answered a
  // question about yet.
  verdicts?: RecordedVerdict[];
  // Present only when the scan was saved: the caller sent an API key and
  // the server has storage. Absent for anonymous scans.
  savedAs?: string;
  url: string;
  scannedAt: string;
  score: number;
  summary: { critical: number; serious: number; moderate: number; minor: number; total: number };
  categorySummary: { accessibility: number; designClarity: number; darkPattern: number };
  findings: AccessibilityFinding[];
  // Optional — absent on older backends or when the reading-order walk failed.
  screenReaderScript?: ScreenReaderScript;
  // Absent on older backends.
  conformance?: ConformanceSummary;
  // Absent on older backends.
  wcag22?: Wcag22Readiness;
  // Downscaled base64 JPEG of the page, used by the vision simulators.
  // Checks the engine ran and could not settle — a person decides these.
  undecidedChecks?: Array<{ ruleId: string; count: number; help: string; helpUrl?: string }>;
  // Checks a person makes by hand, written from what this scan saw. Never
  // findings and never scored. Optional: older reports carry none.
  manualChecks?: ManualCheck[];
  pagePreview?: string;
  // The preview with the consent layer hidden — present only when the scan
  // found a cookie banner covering the page.
  pagePreviewBehindConsent?: string;
  meta: {
    axeVersion: string;
    renderTimeMs: number;
    /** Time per render phase; goto + subresources is the page's own load. */
    renderPhaseMs?: Record<string, number>;
    aiReviewTimeMs: number;
    aiReviewStatus: AiReviewStatus;
    // Checks that didn't finish on this run. The score only counts what ran,
    // so an incomplete scan can look better than a complete one — the report
    // says so rather than letting the number stand unqualified.
    incompleteChecks?: string[];
    // Only when the Tab walk was cut short: how many stops it did walk.
    tabWalkStops?: number;
    // Third-party accessibility overlays seen on the page. A statement about
    // how the page was measured, never a finding: see OverlayNotes.
    overlays?: DetectedOverlay[];
    // Set when what was checked was a document rather than a web page. Several
    // sections of the report do not apply to one.
    documentKind?: "pdf";
    documentPages?: number;
    model?: string;
    // The plain-language rewrite: whether it ran, and how many of the page's
    // axe rules it reached.
    plainLanguage?: {
      status: "completed" | "partial" | "timed_out" | "failed" | "not_configured" | "disabled_by_request" | "off_for_scans";
      model?: string;
      rules: number;
      rewritten: number;
      ms: number;
    };
  };
}

// One page's line in a site audit.
export interface PageSummary {
  url: string;
  label: string;
  score: number;
  findingCount: number;
  // Present when the page couldn't be scanned — never treat as a clean page.
  error?: string;
  errorReason?: FailureReason;
}

// An issue found on every scanned page: almost always a template problem, so
// one fix covers the whole site.
export interface SiteWideIssue {
  ruleId: string;
  title: string;
  severity: Severity;
  pageCount: number;
  totalOccurrences: number;
  wcagCriterion?: string;
  helpUrl?: string;
}

// Where two pages disagree with each other. Only a crawl can produce these:
// WCAG 3.2.3 and 3.2.4 are about the relationship between pages, and one page
// is trivially consistent with itself.
export interface ConsistencyIssue {
  criterion: "3.2.3" | "3.2.4";
  ruleId: string;
  title: string;
  description: string;
  pages: string[];
  /** Pages in a different order, or links under more than one name.
   *  Optional: older reports do not carry it. */
  count?: number;
}

/** An accessibility overlay the scan saw (backend types/report.ts). */
export interface DetectedOverlay {
  vendor: string;
  /** The script as the page loaded it, query string removed. Absent when
   *  the widget was there and its script came from an unrecognised address. */
  scriptUrl?: string;
  /** Whether the vendor's widget element was in the document when the page
   *  was measured. False: the script tag was there, the widget had not
   *  started. */
  widgetOnPage: boolean;
}

/** The same, rolled up over a site crawl (backend aggregateAudit.ts). */
export interface SiteOverlay {
  vendor: string;
  scriptUrl?: string;
  pageCount: number;
  widgetPageCount: number;
}

/** One element of the scanned page a manual check applies to. */
export interface ManualCheckTarget {
  selector: string;
  label?: string;
  detail?: string;
}

/** A check a person makes by hand, written by the server for the scanned
 *  page (backend/src/types/report.ts, manualCheckSchema). */
export interface ManualCheck {
  id: string;
  title: string;
  criteria: Array<{ id: string; name: string; level: "A" | "AA"; newIn22?: boolean }>;
  found: string;
  why: string;
  needs: string;
  targets: ManualCheckTarget[];
  targetCount: number;
  steps: string[];
  pass: string;
  fail: string;
}

/** The same check for a site: the pages it applies to, and the page its
 *  steps were written for. */
export interface SiteManualCheck extends ManualCheck {
  writtenFor: string;
  pages: Array<{ url: string; targetCount: number; targets: ManualCheckTarget[] }>;
}

/** The documents the scanned pages link to, each counted once (backend
 *  aggregateAudit.ts). A site audit opens none of them, so pdfChecked is 0. */
export interface SiteDocuments {
  counts: Record<"pdf" | "word" | "excel" | "powerpoint", number>;
  total: number;
  otherSites: number;
  pdfChecked: number;
  /** Pages with more links than were read: the counts are a floor. */
  pagesWithLinksNotRead?: number;
  items: Array<{ url: string; kind: "pdf" | "word" | "excel" | "powerpoint"; sameOrigin: boolean; text: string; pageCount: number }>;
}

export interface SiteAudit {
  // Absent when no scanned page links to a document, and on older audits.
  documents?: SiteDocuments;
  // Optional: older audits carry none.
  wcag22?: Wcag22Readiness;
  // Checks to do by hand across the scanned pages. Optional: older audits
  // carry none.
  manualChecks?: SiteManualCheck[];
  // Overlays seen on the scanned pages. Optional: older reports carry none.
  overlays?: SiteOverlay[];
  entryUrl: string;
  scannedAt: string;
  pagesScanned: number;
  pagesFailed: number;
  averageScore: number;
  worstPage?: PageSummary;
  pages: PageSummary[];
  siteWide: SiteWideIssue[];
  conformance: ConformanceSummary;
  // Optional so a report from an older backend still parses.
  consistency?: ConsistencyIssue[];
  // Checks that did not finish on at least one page. Optional so a report
  // from an older backend still parses.
  incompleteChecks?: string[];
  // Present when the audit was saved: the caller sent an API key.
  savedAs?: string;
}

// Sign-in details for scanning a page behind a login. Sent with one scan and
// nothing else: the backend holds them in memory for that scan, never stores
// or logs them, and never passes them to the AI layer.
export type AuthConfig =
  | { kind: "form"; loginUrl: string; username: string; password: string }
  | { kind: "cookies"; cookies: Array<{ name: string; value: string; domain?: string; path?: string }> };

// `blocked` is set when the site refused the scanner (bot protection, a
// CAPTCHA challenge). It isn't a fault in the request, so the widget shows
// guidance rather than a red error.
/** The Authorization header when a key is set, and nothing when it is not:
 *  an anonymous request must not carry an empty bearer. */
export function authHeaders(): Record<string, string> {
  const key = getApiKey();
  return key ? { Authorization: `Bearer ${key}` } : {};
}

/** The values in a failure's sentence, sent so the sentence can be worded
 *  in the reader's language (lib/failureText). */
export type FailureReason =
  | { code: "refused"; host: string; status: number }
  | { code: "challenge"; host: string; label: string }
  | { code: "page-status"; host: string; status: number }
  | { code: "document-status"; status: number };

// Several scans in a short time. The limiter's own answer is English and
// about requests, not checks.
const RATE_LIMITED = "You've started several checks in a short time. Wait a minute, then try again.";

export class ScanError extends Error {
  blocked: boolean;
  constructor(message: string, blocked = false) {
    super(message);
    this.blocked = blocked;
  }
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Gateway/unavailable statuses that occur briefly while the backend is
// restarting (e.g. during a deploy) — worth a quick retry rather than an
// error. Rate-limit (429) and real 4xx/5xx are NOT retried; they carry a
// meaningful message the user should see.
const TRANSIENT_STATUSES = new Set([502, 503, 504]);

// A single page scan is generous: render, AI review and a second visit for
// screenshots. A whole-site audit walks several pages, so it gets far longer.
// Neither is a target — they are the point at which waiting has clearly stopped
// being useful.
const SCAN_TIMEOUT_MS = 180_000;
const AUDIT_TIMEOUT_MS = 900_000;

/**
 * fetch with a deadline.
 *
 * Without one, a backend that accepts the connection and then never answers
 * leaves the spinner turning forever with nothing the visitor can do but
 * reload and lose their place. That is not hypothetical: it happens for the
 * half-minute or so around every deploy. An honest "it stopped responding"
 * beats an animation that means nothing.
 */
async function fetchWithDeadline(url: string, init: RequestInit, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
const MAX_ATTEMPTS = 3;

export async function scanUrl(
  apiBase: string,
  url: string,
  includeAiReview: boolean,
  auth?: AuthConfig,
  // The channel the caller is watching on /api/scan/progress/:id, if any.
  // A handle, never data - the widget invents it per scan.
  progressId?: string
): Promise<AccessibilityReport> {
  const endpoint = `${apiBase.replace(/\/$/, "")}/api/scan`;
  // The language rides with the request: the conformance checklist is
  // translated server-side so the emailed and printed copies carry it too.
  const body = JSON.stringify({ url, includeAiReview, language: getLang(), ...(auth ? { auth } : {}), ...(progressId ? { progressId } : {}) });

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let response: Response;
    try {
      response = await fetchWithDeadline(
        endpoint,
        { method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body },
        SCAN_TIMEOUT_MS
      );
    } catch (err) {
      // A deadline is a real answer, not a blip: retrying spends another three
      // minutes to say the same thing.
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new ScanError(t("The scanner stopped answering partway through the scan. Scan the page again."));
      }
      // Connection failure — the service may just be briefly restarting.
      // Retry a couple of times before giving up.
      if (attempt < MAX_ATTEMPTS) {
        await delay(1500 * attempt);
        continue;
      }
      throw new ScanError(t("Couldn't reach the scanner. Check your connection, then try again in a minute."));
    }

    if (TRANSIENT_STATUSES.has(response.status) && attempt < MAX_ATTEMPTS) {
      // These statuses are retried because they usually mean the backend was
      // briefly restarting. A render timeout arrives as 504 and is nothing of
      // the sort: it's a real answer about this page, and retrying it spends
      // another full render budget to fail exactly the same way. Three
      // attempts meant a slow page took three times as long to say so.
      const peek = await response
        .clone()
        .json()
        .catch(() => ({}) as { timedOut?: boolean });
      if (!peek.timedOut) {
        await delay(1500 * attempt);
        continue;
      }
    }

    if (response.status === 429) throw new ScanError(t(RATE_LIMITED));
    if (!response.ok) {
      const errBody = await response
        .json()
        .catch(() => ({}) as { error?: string; blocked?: boolean; reason?: FailureReason });
      throw new ScanError(
        errBody.error
          ? failureText(errBody.error, errBody.reason)
          : tf("The scan failed (HTTP {status}). Please try again.", { status: response.status }),
        errBody.blocked === true
      );
    }

    return response.json();
  }

  throw new ScanError(t("Couldn't reach the scanner. Check your connection, then try again in a minute."));
}

export async function auditSite(
  apiBase: string,
  url: string,
  maxPages: number,
  auth?: AuthConfig
): Promise<SiteAudit> {
  const endpoint = `${apiBase.replace(/\/$/, "")}/api/audit`;
  const body = JSON.stringify({ url, maxPages, language: getLang(), ...(auth ? { auth } : {}) });

  // No retry loop here, unlike scanUrl: an audit is minutes of server work,
  // so silently firing a second one on a blip would be expensive and could
  // double-scan the site.
  let response: Response;
  try {
    response = await fetchWithDeadline(
      endpoint,
      { method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body },
      AUDIT_TIMEOUT_MS
    );
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ScanError(t("The scanner stopped answering partway through the site audit. Run the audit again."));
    }
    throw new ScanError(t("Couldn't reach the scanner. Check your connection, then try again in a minute."));
  }

  if (response.status === 429) throw new ScanError(t(RATE_LIMITED));
  if (!response.ok) {
    const errBody = await response
      .json()
      .catch(() => ({}) as { error?: string; blocked?: boolean; reason?: FailureReason });
    throw new ScanError(
      errBody.error
        ? failureText(errBody.error, errBody.reason)
        : tf("The site audit failed (HTTP {status}). Run the audit again.", { status: response.status }),
      errBody.blocked === true
    );
  }

  return response.json();
}

/** What happened when we asked the service to email a report. */
export type EmailReportResult = "sent" | "not_configured" | "rejected" | "failed";

/**
 * Ask the service to email a report to an address the visitor typed.
 *
 * The report travels with the request because nothing is stored server-side
 * yet — there is no id to send instead. The server renders the message from
 * this report after validating it, and never from anything the client
 * writes, so what arrives cannot be steered from here.
 *
 * Never throws. Every outcome is one of four words the caller can put in
 * front of a person: a thrown error here would surface as "something went
 * wrong", and "email isn't set up on this scanner" is a different sentence
 * from "that address was refused".
 */
export async function emailReport(
  apiBase: string,
  to: string,
  report: AccessibilityReport
): Promise<EmailReportResult> {
  const endpoint = `${apiBase.replace(/\/$/, "")}/api/report/email`;
  let response: Response;
  try {
    response = await fetchWithDeadline(
      endpoint,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, report }),
      },
      30_000
    );
  } catch {
    return "failed";
  }
  if (response.ok) return "sent";
  if (response.status === 503) return "not_configured";
  if (response.status === 400) return "rejected";
  return "failed";
}


/** One open question of guided manual testing — the server's shape. */
export interface GuidedQuestion {
  criterion: string;
  name: string;
  level: "A" | "AA";
  question: string;
  whyAsking: string;
  answered: RecordedVerdict | null;
}

export interface QuestionsResult {
  origin: string;
  fromScan: { id: string; scannedAt: string };
  answered: number;
  open: number;
  questions: GuidedQuestion[];
}

/** A saved scan as the server lists it. */
export interface StoredScanSummary {
  id: string;
  url: string;
  origin: string;
  scannedAt: string;
  score: number;
  findingCount: number;
  scoreChange?: number;
  ruleIds: string[];
  severity: { critical: number; serious: number; moderate: number; minor: number };
  conformanceFailed: number;
}

export interface StorageStatus {
  configured: boolean;
  durable: boolean;
  reason?: string;
}

async function authed<T>(apiBase: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${apiBase.replace(/\/$/, "")}${path}`, {
    ...init,
    // Content-Type only when there is a body. A DELETE that declared JSON
    // and sent nothing was refused with "Body cannot be empty" — measured
    // on the schedule row's delete.
    headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...authHeaders(), ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string; detail?: string };
  if (!res.ok) {
    // 501 is "the server has no storage", 401 is "this key is wrong" — the
    // two things a person needs to be told apart.
    throw new ScanError(body.detail ?? body.error ?? `Request failed with status ${res.status}`);
  }
  return body;
}

export const fetchStorage = (apiBase: string) =>
  authed<{ storage: StorageStatus }>(apiBase, "/api/storage").then((r) => r.storage);

/** Who the key belongs to — the check a pasted key gets before it is kept. */
export const fetchAccount = (apiBase: string) =>
  authed<{ account: { id: string; email: string; label: string | null } }>(apiBase, "/api/account").then((r) => r.account);

export const fetchQuestions = (apiBase: string, origin: string) =>
  authed<QuestionsResult>(apiBase, `/api/verdicts/questions?origin=${encodeURIComponent(origin)}`);

/** The account's scans of one page, newest first. By page and not by site:
 *  twenty scans of other pages would push this page's own out of the answer. */
export const fetchServerHistory = (apiBase: string, url: string) =>
  authed<{ scans: StoredScanSummary[] }>(apiBase, `/api/scans?url=${encodeURIComponent(url)}&limit=20`).then((r) => r.scans);

export interface VerdictInput {
  origin: string;
  criterion: string;
  status: RecordedVerdict["status"];
  note?: string;
  decidedBy: string;
  pageUrl?: string;
}

export const recordVerdict = (apiBase: string, input: VerdictInput) =>
  authed<{ verdict: RecordedVerdict }>(apiBase, "/api/verdicts", { method: "POST", body: JSON.stringify(input) }).then((r) => r.verdict);

export const setFindingState = (
  apiBase: string,
  input: { origin: string; fingerprint: string; state: TriageState; note?: string; decidedBy: string }
) =>
  authed<{ decision: { state: TriageState; note: string | null; decidedBy: string; decidedAt: string } }>(
    apiBase,
    "/api/findings/state",
    { method: "POST", body: JSON.stringify(input) }
  ).then((r) => r.decision);

/** A scheduled scan as the server keeps it. */
export interface Schedule {
  id: string;
  url: string;
  everyHours: number;
  notifyEmail: string | null;
  enabled: boolean;
  nextRunAt: string;
  lastRunAt: string | null;
  lastScore: number | null;
  lastScanId: string | null;
  lastError: string | null;
  createdAt: string;
}
export interface SchedulerStatus { enabled: boolean; mail: boolean }

export const fetchSchedules = (apiBase: string) =>
  authed<{ schedules: Schedule[]; scheduler: SchedulerStatus }>(apiBase, "/api/schedules");

export const createSchedule = (apiBase: string, input: { url: string; everyHours: number; notifyEmail?: string }) =>
  authed<{ schedule: Schedule; scheduler: SchedulerStatus; warnings?: string[] }>(apiBase, "/api/schedules", {
    method: "POST",
    body: JSON.stringify(input),
  });

/** Changes the interval or the email. What is left out stays; null takes the
 *  email away. */
export const updateSchedule = (apiBase: string, id: string, input: { everyHours?: number; notifyEmail?: string | null }) =>
  authed<{ schedule: Schedule; scheduler: SchedulerStatus; warnings?: string[] }>(apiBase, `/api/schedules/${encodeURIComponent(id)}`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const setScheduleEnabled = (apiBase: string, id: string, enabled: boolean) =>
  authed<{ schedule: Schedule }>(apiBase, `/api/schedules/${encodeURIComponent(id)}/enabled`, {
    method: "POST",
    body: JSON.stringify({ enabled }),
  }).then((r) => r.schedule);

export const deleteSchedule = (apiBase: string, id: string) =>
  authed<{ deleted: string }>(apiBase, `/api/schedules/${encodeURIComponent(id)}`, { method: "DELETE" });
