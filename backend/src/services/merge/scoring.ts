import type { AccessibilityFinding, CategorySummary, Severity, SeveritySummary } from "../../types/report.js";
import { normalizeCriterionId } from "../conformance/wcagCriteria.js";

const WEIGHTS: Record<Severity, number> = { critical: 10, serious: 5, moderate: 2, minor: 1 };
// Per-severity penalty caps prevent a large pile of low-severity findings
// (e.g. 40 minor issues) from outscoring a page with a handful of critical
// ones — each bucket's contribution saturates before summing.
const CAPS: Record<Severity, number> = { critical: 100, serious: 50, moderate: 30, minor: 20 };

// Score/summary only ever consider category:"accessibility" findings — see
// types/report.ts for why design-clarity and dark-pattern findings are kept
// out of the accessibility score.
export function summarizeSeverity(findings: AccessibilityFinding[]): SeveritySummary {
  const accessibilityFindings = findings.filter((f) => f.category === "accessibility");
  const summary: SeveritySummary = {
    critical: 0,
    serious: 0,
    moderate: 0,
    minor: 0,
    total: accessibilityFindings.length,
  };
  for (const f of accessibilityFindings) summary[f.severity] += 1;
  return summary;
}

// Where the linear scale runs out and the curve takes over. Below this the
// score is exactly 100 minus the penalty, as it has always been.
const LINEAR_FLOOR = 10;
const LINEAR_LIMIT = 100 - LINEAR_FLOOR;

/**
 * Turns the severity summary into a score out of 100.
 *
 * The penalty is linear up to LINEAR_LIMIT and then decays, and that second
 * part exists for a reason worth stating: the caps sum to 200 while only 100
 * of it could ever show, so every site past 100 penalty scored exactly 0 and
 * stayed there.
 *
 * Measured on a real page: 7 critical, 10 serious, 11 moderate is a penalty of
 * 142. Fixing half the serious findings — real work, a real improvement for
 * real visitors — moved the penalty to 117 and the score not at all. Nothing
 * below the top of the pile could ever show progress, which makes the score
 * useless exactly where someone most needs encouragement, and quietly
 * contradicts the re-scan history sitting underneath it saying five problems
 * are gone.
 *
 * The curve is continuous at the join (both give 10 there) and strictly
 * decreasing after it, but the score is a whole number, so past the join a
 * fix does not always show: penalties 164 to 200 all round to 5, and on a
 * page with 10 critical, 10 serious, 15 moderate and 10 minor findings
 * (penalty 200), fixing four serious ones leaves it at 5 (measured 18 Dec
 * 2026). Nine whole numbers cannot mark a
 * hundred penalty points one by one; the counts beside the score still move.
 * Nothing below that point changes: every score in the 10-100 range is exactly
 * what it was before, so this does not re-baseline anyone's history.
 */
export function computeScore(summary: SeveritySummary): number {
  let penalty = 0;
  for (const severity of Object.keys(WEIGHTS) as Severity[]) {
    const raw = summary[severity] * WEIGHTS[severity];
    penalty += Math.min(raw, CAPS[severity]);
  }

  if (penalty <= LINEAR_LIMIT) return 100 - penalty;

  // Hyperbolic decay: approaches zero without reaching it while the page still
  // has any penalty at all. A page in this range is in serious trouble and the
  // single digit says so; what matters is that the digit still moves.
  return Math.max(0, Math.round((LINEAR_FLOOR * LINEAR_LIMIT) / penalty));
}

/**
 * The score for a set of findings — the one place that knows what counts.
 *
 * Two exclusions, and they were both living somewhere else. Category is
 * handled by summarizeSeverity below; the level was an inline filter repeated
 * at each call site, with the test asserting it through a third private copy
 * of the same expression. Nothing in this module knew the rule, so every one
 * of those could have been deleted and the suite would still have passed:
 * the test was checking its own helper.
 *
 * AAA is out because this report measures WCAG 2.1 A and AA, and the cards
 * say so — "worth doing, not required, not scored". Marking a site down
 * against a standard it is not being held to would make that line false.
 * The findings stay in the report and in the triage counts, which is why the
 * summary total can exceed what the score was computed from.
 */
/* Criteria that exist only in WCAG 2.2. The score line names WCAG 2.1 AA.
   EN 301 549 v4.1.1 adopts 2.2 and was published on 2 September 2026, but
   it is not yet cited in the Official Journal, so v3.2.1 and WCAG 2.1 are
   still what the law points at (checked 18 December 2026; wcag22Readiness
   has the dates). Until the citation, a 2.2-only finding moving the
   number would hold the site to a standard it is not being held to — the
   same reasoning as the AAA filter beside it. These findings surface
   through the WCAG 2.2 readiness block instead. */
const WCAG22_ONLY = new Set(["2.4.11", "2.4.12", "2.4.13", "2.5.7", "2.5.8", "3.2.6", "3.3.7", "3.3.8"]);

export function scoreFindings(findings: AccessibilityFinding[]): number {
  return computeScore(
    summarizeSeverity(
      findings.filter((f) => {
        if (f.wcagLevel === "AAA") return false;
        const id = normalizeCriterionId(f.wcagCriterion);
        if (id && WCAG22_ONLY.has(id)) return false;
        // No AI judgement moves the number, criterion or not. Until 22 Nov
        // 2026 an AI card whose criterion survived the allow-list counted,
        // and on a broken form the model described the two unlabelled
        // fields the label rule had already found: one repair, billed
        // twice. A score that is sold as a measure has to be built from
        // measurements; the model's cards stay in the report, marked as
        // its view, and a person decides whether they are right.
        if (f.source === "ai-review") return false;
        return true;
      })
    )
  );
}

export function summarizeCategories(findings: AccessibilityFinding[]): CategorySummary {
  const summary: CategorySummary = { accessibility: 0, designClarity: 0, darkPattern: 0 };
  for (const f of findings) {
    if (f.category === "accessibility") summary.accessibility += 1;
    else if (f.category === "design-clarity") summary.designClarity += 1;
    else summary.darkPattern += 1;
  }
  return summary;
}
