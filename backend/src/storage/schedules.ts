import { randomBytes, randomUUID } from "node:crypto";
import { maskWebhook } from "../services/notify/webhook.js";
import { getDb } from "./db.js";

/**
 * Scheduled scans — the standing instruction behind "tell me when it gets
 * worse". A row says what to scan and how often; the scheduler service
 * runs what is due and writes back what happened, including the error when
 * it did not, so a schedule that has been failing for a month is visible
 * as one rather than looking merely quiet.
 */
export interface Schedule {
  id: string;
  url: string;
  everyHours: number;
  notifyEmail: string | null;
  // The webhook, masked to its host and last four characters: the full
  // address is a secret (anyone holding a Slack hook can post to the
  // channel), so it is never sent back once stored.
  notifyWebhook: string | null;
  enabled: boolean;
  nextRunAt: string;
  lastRunAt: string | null;
  lastScore: number | null;
  lastScanId: string | null;
  lastError: string | null;
  // Failed runs since the last one that worked, and when the owner was told.
  // Both go back to nothing when a run works.
  failureCount: number;
  failureAlertedAt: string | null;
  createdAt: string;
}

export const MIN_EVERY_HOURS = 1;
export const MAX_EVERY_HOURS = 24 * 90;

type Row = {
  id: string; account_id?: string; url: string; every_hours: number; notify_email: string | null; enabled: number;
  next_run_at: string; last_run_at: string | null; last_score: number | null; last_scan_id: string | null; last_error: string | null; created_at: string;
  notify_webhook: string | null; webhook_secret?: string | null; failure_count: number; failure_alerted_at: string | null;
};

const toSchedule = (r: Row): Schedule => ({
  id: r.id,
  url: r.url,
  everyHours: r.every_hours,
  notifyEmail: r.notify_email,
  notifyWebhook: maskWebhook(r.notify_webhook),
  enabled: r.enabled === 1,
  nextRunAt: r.next_run_at,
  lastRunAt: r.last_run_at,
  lastScore: r.last_score,
  lastScanId: r.last_scan_id,
  lastError: r.last_error,
  failureCount: r.failure_count,
  failureAlertedAt: r.failure_alerted_at,
  createdAt: r.created_at,
});

const COLS = "id, account_id, url, every_hours, notify_email, enabled, next_run_at, last_run_at, last_score, last_scan_id, last_error, created_at, notify_webhook, failure_count, failure_alerted_at";

function hoursError(hours: number): string | null {
  return Number.isFinite(hours) && hours >= MIN_EVERY_HOURS && hours <= MAX_EVERY_HOURS
    ? null
    : `everyHours must be between ${MIN_EVERY_HOURS} and ${MAX_EVERY_HOURS}.`;
}

// Made here and shown once, in the answer to the request that set the
// webhook: the receiver keeps it to check each alert's x-a11y-signature.
const newWebhookSecret = () => randomBytes(24).toString("hex");

const hoursAfter = (from: string | Date, hours: number) => new Date(new Date(from).getTime() + hours * 3_600_000).toISOString();

export function createSchedule(
  accountId: string,
  input: { url: string; everyHours: number; notifyEmail?: string; notifyWebhook?: string }
): { schedule?: Schedule; webhookSecret?: string; error?: string } {
  const db = getDb();
  if (!db) return { error: "storage not configured" };
  const hours = Math.round(input.everyHours);
  const wrongHours = hoursError(hours);
  if (wrongHours) return { error: wrongHours };
  const now = new Date();
  const schedule: Schedule = {
    id: randomUUID(),
    url: input.url,
    everyHours: hours,
    notifyEmail: input.notifyEmail?.trim() || null,
    notifyWebhook: maskWebhook(input.notifyWebhook?.trim() || null),
    enabled: true,
    // First run is due now: a person who sets up a schedule wants to see
    // it work, not wait a day to find out the URL was wrong.
    nextRunAt: now.toISOString(),
    lastRunAt: null,
    lastScore: null,
    lastScanId: null,
    lastError: null,
    failureCount: 0,
    failureAlertedAt: null,
    createdAt: now.toISOString(),
  };
  const webhook = input.notifyWebhook?.trim() || null;
  const webhookSecret = webhook ? newWebhookSecret() : undefined;
  db.prepare(
    `INSERT INTO schedules (id, account_id, url, every_hours, notify_email, enabled, next_run_at, created_at, notify_webhook, webhook_secret)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
  ).run(
    schedule.id, accountId, schedule.url, schedule.everyHours, schedule.notifyEmail, schedule.nextRunAt, schedule.createdAt,
    webhook, webhookSecret ?? null
  );
  return { schedule, ...(webhookSecret ? { webhookSecret } : {}) };
}

export function listSchedules(accountId: string): Schedule[] {
  const db = getDb();
  if (!db) return [];
  return (db.prepare(`SELECT ${COLS} FROM schedules WHERE account_id = ? ORDER BY created_at DESC`).all(accountId) as Row[]).map(toSchedule);
}

export function getSchedule(accountId: string, id: string): Schedule | null {
  const db = getDb();
  if (!db) return null;
  const row = db.prepare(`SELECT ${COLS} FROM schedules WHERE id = ? AND account_id = ?`).get(id, accountId) as Row | undefined;
  return row ? toSchedule(row) : null;
}

/**
 * Changes how often a schedule runs and who it tells. A field left out stays
 * as it is; null takes an email or a webhook away.
 *
 * A new interval counts from the last run, so a weekly schedule made daily
 * runs today if its last run was three days ago. A run already due stays due:
 * it may be one the owner asked for with "run it now".
 *
 * A new webhook address gets a new signing secret, returned this once. The
 * old one was given to whoever ran the old address. The same address again
 * keeps its secret, so saving a form unchanged breaks no receiver.
 */
export function updateSchedule(
  accountId: string,
  id: string,
  input: { everyHours?: number; notifyEmail?: string | null; notifyWebhook?: string | null },
  now = new Date()
): { schedule?: Schedule; webhookSecret?: string; error?: string } {
  const db = getDb();
  if (!db) return { error: "storage not configured" };
  const row = db.prepare(`SELECT ${COLS}, webhook_secret FROM schedules WHERE id = ? AND account_id = ?`).get(id, accountId) as Row | undefined;
  if (!row) return {};

  let hours = row.every_hours;
  let nextRunAt = row.next_run_at;
  if (input.everyHours !== undefined) {
    hours = Math.round(input.everyHours);
    const wrongHours = hoursError(hours);
    if (wrongHours) return { error: wrongHours };
    const nowIso = now.toISOString();
    if (hours !== row.every_hours && row.last_run_at && nextRunAt > nowIso) {
      const next = hoursAfter(row.last_run_at, hours);
      nextRunAt = next > nowIso ? next : nowIso;
    }
  }
  const email = input.notifyEmail === undefined ? row.notify_email : input.notifyEmail?.trim() || null;
  const webhook = input.notifyWebhook === undefined ? row.notify_webhook : input.notifyWebhook?.trim() || null;
  const webhookSecret = webhook && webhook !== row.notify_webhook ? newWebhookSecret() : undefined;

  db.prepare(
    "UPDATE schedules SET every_hours = ?, next_run_at = ?, notify_email = ?, notify_webhook = ?, webhook_secret = ? WHERE id = ? AND account_id = ?"
  ).run(hours, nextRunAt, email, webhook, webhook ? webhookSecret ?? row.webhook_secret ?? null : null, id, accountId);
  return { schedule: getSchedule(accountId, id) ?? undefined, ...(webhookSecret ? { webhookSecret } : {}) };
}

export function setScheduleEnabled(accountId: string, id: string, enabled: boolean): boolean {
  const db = getDb();
  if (!db) return false;
  return Number(db.prepare("UPDATE schedules SET enabled = ? WHERE id = ? AND account_id = ?").run(enabled ? 1 : 0, id, accountId).changes) > 0;
}

/** Makes a schedule due now, for "run it again". */
export function requestRun(accountId: string, id: string): boolean {
  const db = getDb();
  if (!db) return false;
  return Number(db.prepare("UPDATE schedules SET next_run_at = ? WHERE id = ? AND account_id = ?").run(new Date().toISOString(), id, accountId).changes) > 0;
}

export function deleteSchedule(accountId: string, id: string): boolean {
  const db = getDb();
  if (!db) return false;
  return Number(db.prepare("DELETE FROM schedules WHERE id = ? AND account_id = ?").run(id, accountId).changes) > 0;
}

/** What the scheduler should run now. Account id travels with each row
 *  because the run saves under it. */
export function dueSchedules(limit: number, now = new Date()): Array<Schedule & ScheduleSecrets & { accountId: string }> {
  const db = getDb();
  if (!db) return [];
  const rows = db
    .prepare(`SELECT ${COLS}, webhook_secret FROM schedules WHERE enabled = 1 AND next_run_at <= ? ORDER BY next_run_at ASC LIMIT ?`)
    .all(now.toISOString(), limit) as Row[];
  return rows.map((r) => ({ ...toSchedule(r), ...secretsOf(r), accountId: r.account_id! }));
}

/** The unmasked webhook and its signing secret: for the scheduler only, never for a response. */
export interface ScheduleSecrets {
  webhookUrl: string | null;
  webhookSecret: string | null;
}
const secretsOf = (r: Row): ScheduleSecrets => ({ webhookUrl: r.notify_webhook, webhookSecret: r.webhook_secret ?? null });

/** One schedule's webhook and secret, for a test alert sent by its owner. */
export function scheduleSecrets(accountId: string, id: string): ScheduleSecrets | null {
  const db = getDb();
  if (!db) return null;
  const row = db.prepare(`SELECT ${COLS}, webhook_secret FROM schedules WHERE id = ? AND account_id = ?`).get(id, accountId) as Row | undefined;
  return row ? secretsOf(row) : null;
}

/**
 * Records a run — and advances next_run_at either way. A failing schedule
 * that stayed due would be retried every tick, which is how a dead site
 * turns into a browser pool doing nothing else.
 *
 * The interval is read here and not taken from the caller: a scan runs for a
 * minute or more, and its owner may have changed the interval meanwhile.
 *
 * Returns how many runs in a row have now failed, 0 after one that worked.
 */
export function markRun(id: string, result: { scanId: string; score: number } | { error: string }, now = new Date()): number {
  const db = getDb();
  if (!db) return 0;
  const row = db.prepare("SELECT every_hours, failure_count FROM schedules WHERE id = ?").get(id) as
    | { every_hours: number; failure_count: number }
    | undefined;
  // Deleted while it ran.
  if (!row) return 0;
  const next = hoursAfter(now, row.every_hours);
  if ("error" in result) {
    db.prepare("UPDATE schedules SET last_run_at = ?, next_run_at = ?, last_error = ?, failure_count = ? WHERE id = ?").run(
      now.toISOString(), next, result.error, row.failure_count + 1, id
    );
    return row.failure_count + 1;
  }
  db.prepare(
    `UPDATE schedules SET last_run_at = ?, next_run_at = ?, last_score = ?, last_scan_id = ?, last_error = NULL,
            failure_count = 0, failure_alerted_at = NULL WHERE id = ?`
  ).run(now.toISOString(), next, result.score, result.scanId, id);
  return 0;
}

/** The owner has been told that this schedule keeps failing. */
export function markFailureAlerted(id: string, now = new Date()): void {
  getDb()?.prepare("UPDATE schedules SET failure_alerted_at = ? WHERE id = ?").run(now.toISOString(), id);
}
