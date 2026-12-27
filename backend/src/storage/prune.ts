import { getDb } from "./db.js";
import { env } from "../config/env.js";

/**
 * Keeps a site's history bounded: older than SCAN_RETENTION_DAYS, or beyond
 * the newest SCANS_PER_SITE_MAX, goes. Runs on every save so the ceiling is
 * always in force, and only for the site just saved so the cost is one
 * small DELETE. Verdicts are untouched — they are the record, and a
 * decision about a site does not expire with the scan that prompted it.
 *
 * Page scans and site audits are held to the same two limits, each table
 * counted on its own: a site scanned page by page every day must not push
 * out its audits. An audit is the larger row of the two, and was the one
 * nothing ever removed.
 */
export function pruneSite(table: "scans" | "audits", accountId: string, origin: string): void {
  const db = getDb();
  if (!db) return;
  const cutoff = new Date(Date.now() - env.SCAN_RETENTION_DAYS * 86_400_000).toISOString();
  db.prepare(`DELETE FROM ${table} WHERE account_id = ? AND origin = ? AND scanned_at < ?`).run(accountId, origin, cutoff);
  db.prepare(
    `DELETE FROM ${table} WHERE account_id = ? AND origin = ? AND id NOT IN (
       SELECT id FROM ${table} WHERE account_id = ? AND origin = ?
        ORDER BY scanned_at DESC, rowid DESC LIMIT ?)`
  ).run(accountId, origin, accountId, origin, env.SCANS_PER_SITE_MAX);
}
