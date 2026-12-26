import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { storageStatus } from "../storage/db.js";
import { dueSchedules, markFailureAlerted, markRun } from "../storage/schedules.js";
import { getScan, saveScan } from "../storage/scans.js";
import { scanUrlToReport } from "./scanPipeline.js";
import { sendReportEmail } from "./mail/sendReport.js";
import { describeScanFailure } from "./scanFailure.js";
import { sendFailureEmail } from "./notify/failureEmail.js";
import { alertFromReport, sendWebhook, type AnyWebhookAlert, type ScanFailedAlert } from "./notify/webhook.js";
import type { AccessibilityReport } from "../types/report.js";

/**
 * The scheduler: runs whatever is due, one at a time, and tells someone
 * when a site got worse.
 *
 * In-process rather than a queue, on purpose. The scale this serves is a
 * handful of schedules whose runs are minutes apart, on a service that
 * already holds a browser pool; a queue would add a second process and a
 * broker to keep in step with it, for a problem a sixty-second tick
 * solves. If two instances ever run against one database, the second
 * should have SCHEDULER_ENABLED=false — noted in .env.example.
 *
 * ONE scan at a time, and only when the pool has room. Scheduled work must
 * never take the browser a person is waiting on: a person sees the delay,
 * a schedule does not.
 *
 * "Worse" is measured, not felt: the score fell, or a finding appeared
 * whose fingerprint the previous saved scan did not have. A schedule that
 * emailed on every run would be unsubscribed from in a week.
 *
 * A schedule that keeps failing is reported too, once: while it fails it
 * finds nothing worse, so its silence reads as good news. See alertFailure.
 */
export interface RunOutcome {
  scheduleId: string;
  url: string;
  ok: boolean;
  score?: number;
  scoreChange?: number | null;
  newFindings?: number;
  notified?: boolean;
  // Whether the webhook took the alert; absent when none was sent.
  webhooked?: boolean;
  error?: string;
  // How many runs in a row have failed, on a failed run.
  failures?: number;
}

// One failure can be a passing outage. Two in a row, a whole interval apart,
// is a site or a schedule that needs looking at.
const FAILURES_BEFORE_ALERT = 2;

// Injectable so the tick can be tested without a browser.
type Runner = (url: string) => Promise<AccessibilityReport>;
type Mailer = (to: string, report: AccessibilityReport, heading?: string) => Promise<{ ok: boolean }>;
type Hook = (url: string, alert: AnyWebhookAlert, secret?: string | null) => Promise<{ ok: boolean }>;
type FailureMailer = (to: string, alert: ScanFailedAlert) => Promise<{ ok: boolean }>;

let timer: NodeJS.Timeout | null = null;
let running = false;
let lastTickAt: string | null = null;

/** Sent to every account that lists its schedules, so it holds nothing about
 *  a run: the last outcome used to be here, with another account's address
 *  and error in it. Each schedule carries its own. */
export function schedulerStatus() {
  return {
    enabled: env.SCHEDULER_ENABLED && storageStatus().configured,
    running: timer !== null,
    tickSeconds: env.SCHEDULER_TICK_SECONDS,
    lastTickAt,
    mail: Boolean(env.MAIL_API_KEY && env.MAIL_FROM),
  };
}

function newFingerprints(previous: AccessibilityReport | null, current: AccessibilityReport): Set<string> {
  if (!previous) return new Set();
  const known = new Set(previous.findings.map((f) => f.fingerprint).filter(Boolean));
  return new Set(
    current.findings
      .filter((f) => f.category === "accessibility" && f.fingerprint && !known.has(f.fingerprint))
      .map((f) => f.fingerprint!)
  );
}

/**
 * Why a run failed, for the person who set it up.
 *
 * The scan route's own classifier, so the alert names a cause in the words
 * the widget uses for it. Its last resort names none ("Couldn't load or scan
 * the page"). There the browser's own code is added where the error has one,
 * because it is the answer the alert exists to give: a certificate that ran
 * out, for one. The code alone: the rest of the error can hold a path on
 * this server, and the alert goes to an inbox or a channel.
 */
function failureReason(err: unknown, message: string): string {
  const failure = describeScanFailure(err);
  const unexplained = failure.status === 502 && failure.logLevel === "warn";
  const code = unexplained ? /net::ERR_[A-Z0-9_]+/.exec(message)?.[0] : undefined;
  return code ? `${failure.message} (${code})` : failure.message;
}

/**
 * Says once that a schedule keeps failing.
 *
 * Once means delivered once. This server being offline fails the scan and
 * the alert alike, so an alert nobody received is still owed and goes with
 * the next failure.
 */
async function alertFailure(
  due: ReturnType<typeof dueSchedules>[number],
  alert: ScanFailedAlert,
  mailer: FailureMailer,
  hook: Hook,
  now: Date
): Promise<Pick<RunOutcome, "notified" | "webhooked">> {
  if (alert.failures < FAILURES_BEFORE_ALERT || due.failureAlertedAt) return {};
  const told: Pick<RunOutcome, "notified" | "webhooked"> = {};
  if (due.notifyEmail) told.notified = (await mailer(due.notifyEmail, alert)).ok;
  if (due.webhookUrl) told.webhooked = (await hook(due.webhookUrl, alert, due.webhookSecret)).ok;
  if (told.notified || told.webhooked) markFailureAlerted(due.id, now);
  return told;
}

/** One pass over what is due. Exported for the tests; the timer calls it. */
export async function tick(
  runner: Runner = (url) => scanUrlToReport(url, false, undefined, true, undefined, false),
  mailer: Mailer = sendReportEmail,
  now = new Date(),
  hook: Hook = sendWebhook,
  failureMailer: FailureMailer = sendFailureEmail
): Promise<RunOutcome | null> {
  if (running) return null;
  running = true;
  lastTickAt = now.toISOString();
  try {
    const [due] = dueSchedules(1, now);
    if (!due) return null;
    const previous = due.lastScanId ? getScan(due.accountId, due.lastScanId) : null;
    let outcome: RunOutcome;
    try {
      const report = await runner(due.url);
      const scanId = saveScan(due.accountId, report) ?? "";
      const scoreChange = due.lastScore === null ? null : report.score - due.lastScore;
      const freshPrints = newFingerprints(previous, report);
      const fresh = freshPrints.size;
      const worse = (scoreChange !== null && scoreChange < 0) || fresh > 0;
      let notified = false;
      if (worse && due.notifyEmail) {
        const what = [
          scoreChange !== null && scoreChange < 0 ? `score ${due.lastScore} → ${report.score}` : null,
          fresh > 0 ? `${fresh} new finding${fresh === 1 ? "" : "s"}` : null,
        ].filter(Boolean).join(", ");
        notified = (await mailer(due.notifyEmail, report, `Scheduled scan: ${report.url} got worse. ${what}`)).ok;
      }
      // The channel alert is independent of mail: mail may be off on this
      // server, and a team watching Slack or Teams should hear either way.
      let webhooked: boolean | undefined;
      if (worse && due.webhookUrl) {
        const alert = alertFromReport(report, due.lastScore, fresh, scanId || undefined, fresh > 0 ? freshPrints : undefined);
        webhooked = (await hook(due.webhookUrl, alert, due.webhookSecret)).ok;
      }
      markRun(due.id, { scanId, score: report.score }, now);
      outcome = { scheduleId: due.id, url: due.url, ok: true, score: report.score, scoreChange, newFindings: fresh, notified, ...(webhooked !== undefined ? { webhooked } : {}) };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const failures = markRun(due.id, { error: message }, now);
      const told = await alertFailure(
        due,
        { event: "scan.failed", url: due.url, error: failureReason(err, message), failures },
        failureMailer,
        hook,
        now
      );
      outcome = { scheduleId: due.id, url: due.url, ok: false, error: message, failures, ...told };
    }
    logger.info({ outcome }, "scheduled scan");
    return outcome;
  } finally {
    running = false;
  }
}

export function startScheduler(): void {
  if (timer || !env.SCHEDULER_ENABLED || !storageStatus().configured) return;
  timer = setInterval(() => {
    void tick().catch((err) => logger.error({ err }, "scheduler tick failed"));
  }, env.SCHEDULER_TICK_SECONDS * 1000);
  timer.unref();
  logger.info({ tickSeconds: env.SCHEDULER_TICK_SECONDS }, "scheduler started");
}

export function stopScheduler(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
