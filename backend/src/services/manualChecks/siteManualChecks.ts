import type { ManualCheck, ManualCheckTarget } from "../../types/report.js";
import { DIALOG_ESCAPE_STEP, MANUAL_CHECK_ORDER } from "./buildManualChecks.js";

/**
 * The manual checks of several pages as one list for the site.
 *
 * A person testing a site does not want the form test written out ten
 * times. Each kind of check is listed once, with the steps written for the
 * page that has the most to test, and under it every scanned page the check
 * applies to with that page's own elements. A check no page has is not
 * listed: a site with no video has no captions check.
 */

export interface SiteManualCheck extends ManualCheck {
  /** The page the words and steps were written for. */
  writtenFor: string;
  /** Every scanned page this check applies to, in the order scanned. */
  pages: Array<{ url: string; targetCount: number; targets: ManualCheckTarget[] }>;
}

/** Elements listed for each page under a site-level check. */
export const SITE_TARGETS_PER_PAGE = 3;

export function unionManualChecks(
  pages: Array<{ url: string; manualChecks?: ManualCheck[] }>
): SiteManualCheck[] | undefined {
  const byId = new Map<string, SiteManualCheck>();
  for (const page of pages) {
    for (const check of page.manualChecks ?? []) {
      const row = { url: page.url, targetCount: check.targetCount, targets: check.targets.slice(0, SITE_TARGETS_PER_PAGE) };
      const seen = byId.get(check.id);
      if (!seen) {
        byId.set(check.id, { ...check, writtenFor: page.url, pages: [row] });
        continue;
      }
      seen.pages.push(row);
      // The page with the most to test is the one worth writing the steps
      // for. The first page keeps its place on a tie: it is the entry page.
      // The dialog check is shorter where the scan opened every dialog on a
      // page itself, and those steps would leave out most of the test for a
      // page where it opened none, so the full ones win over them.
      const full = (c: ManualCheck) => c.id !== "dialog-keyboard" || c.steps.includes(DIALOG_ESCAPE_STEP);
      if (full(check) === full(seen) ? check.targetCount > seen.targetCount : full(check)) {
        byId.set(check.id, { ...check, writtenFor: page.url, pages: seen.pages });
      }
    }
  }
  if (byId.size === 0) return undefined;
  const place = (id: string) => {
    const i = MANUAL_CHECK_ORDER.indexOf(id);
    return i === -1 ? MANUAL_CHECK_ORDER.length : i;
  };
  return [...byId.values()].sort((a, b) => place(a.id) - place(b.id));
}
