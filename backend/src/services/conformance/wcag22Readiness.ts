import type { AccessibilityFinding } from "../../types/report.js";
import { normalizeCriterionId } from "./wcagCriteria.js";
import { wcag22Text, type ReportLang } from "./criteriaText.js";

// What changes when the law catches up with WCAG 2.2.
//
// The report measures WCAG 2.1 A/AA, because that is what EN 301 549 v3.2.1
// adopts and therefore what the European Accessibility Act currently points
// at. EN 301 549 v4.1.1 adopts WCAG 2.2. It was adopted on 24 August 2026
// and published by ETSI on 2 September 2026.
//
// Published is not yet binding. A harmonised standard carries the
// presumption of conformity only once the Commission cites it in the
// Official Journal, and as of 18 December 2026 it has not: v3.2.1 is still
// the cited version (the Publications Office's database, read that day,
// holds no implementing decision on accessibility standards since
// Decision (EU) 2021/1339, which is in force unamended). The date has
// slipped more than once. This file first said "around October 2026"; the
// trackers then said 30 November and 16 December 2026, and both passed
// with no citation; Deque's write-up of the final standard gives
// 22 January 2027. None of these is a Commission announcement, which is
// why the report says "expected" and names a season, not a day. When the
// citation happens, three things change together: EXPECTED_FROM below, the
// comment in scoring.ts that keeps 2.2-only findings out of the score, and
// the checklist's own standard line. Once it is cited, the bar moves.
//
// This section exists so an owner can see the move coming rather than
// discover it. It is deliberately separate from the conformance checklist:
// mixing the two would mean reporting a site as failing something it is not
// yet required to meet, which is the overclaim this project keeps refusing.
//
// WCAG 2.2 adds nine criteria. Three are AAA and out of scope here, exactly as
// they are in the main checklist. These are the six that become A or AA.

export interface Wcag22Criterion {
  id: string;
  name: string;
  level: "A" | "AA";
  coverage: "automated" | "manual";
  /** The question, for a criterion we have nothing to report on. */
  plain: string;
  /** What to say when this scan already found it failing. */
  failing: string;
  /** Why a person has to judge it, when software cannot. */
  whyManual?: string;
}

export const WCAG_22_NEW_AA: Wcag22Criterion[] = [
  {
    id: "2.4.11",
    name: "Focus Not Obscured (Minimum)",
    level: "AA",
    coverage: "manual",
    plain: "When you press Tab to reach a link or button, can you still see it?",
    failing: "A sticky header or footer hides the link or button you have just tabbed to",
    whyManual:
      "The keyboard walk measures this at each stop it visits. A stop that is fully hidden when it takes focus is reported as failing. A person still has to check the stops the walk did not reach, and judge partial overlap.",
  },
  {
    id: "2.5.7",
    name: "Dragging Movements",
    level: "AA",
    coverage: "manual",
    plain: "Can anything you drag also be done without dragging?",
    failing: "Something can only be done by dragging it",
    whyManual:
      "Software can see that a slider or a sortable list exists. Whether there is another way to do the same job is a judgement about the whole task.",
  },
  {
    id: "2.5.8",
    name: "Target Size (Minimum)",
    level: "AA",
    coverage: "automated",
    plain: "Is everything you tap at least 24 by 24 pixels, or 24 pixels from its neighbour, centre to centre?",
    failing: "Some things you tap are under 24 pixels and packed close together",
  },
  {
    id: "3.2.6",
    name: "Consistent Help",
    level: "A",
    coverage: "manual",
    plain: "Is help always in the same place on every page?",
    failing: "Help sits in a different place from page to page",
    whyManual:
      "This compares one page against every other page, and means knowing which of your links and widgets count as help.",
  },
  {
    id: "3.3.7",
    name: "Redundant Entry",
    level: "A",
    coverage: "manual",
    plain: "Does any form ask for the same information twice?",
    failing: "The same information has to be typed more than once",
    whyManual:
      "It only shows up part way through a multi-step form, which means completing that form as a person would.",
  },
  {
    id: "3.3.8",
    name: "Accessible Authentication (Minimum)",
    level: "AA",
    coverage: "manual",
    plain: "Can people sign in without solving a puzzle or memorising something?",
    failing: "Signing in needs a puzzle, or remembering something, with no other way through",
    whyManual:
      "The scan sees only the page it was given, and sign-in is usually on another. Whether there is another way in is a question about the whole sign-in.",
  },
];

// axe and our own layers tag findings against WCAG 2.1, where target size is
// 2.5.5 at AAA. The same evidence is what 2.5.8 asks about, so the readiness
// view reads it across rather than re-detecting it.
//
// Two rules are deliberately NOT here, and adding them is the tempting
// mistake this comment exists to stop. mobile-target-spacing flags targets
// that PASS 2.5.8 — they are 24px or larger, so the criterion is satisfied
// and the spacing exception is never even consulted; the rule is comfort
// advice beyond the standard. mobile-sticky-coverage measures the
// precondition for a 2.4.11 failure (pinned chrome holding the screen), not
// the failure itself, which is a focused element actually hidden — and
// "already failing" on precondition evidence is an overclaim. A row here
// marks a criterion as failing today; only map a rule whose firing proves
// exactly that.
const RULES_EVIDENCING: Record<string, string[]> = {
  "2.5.8": ["mobile-tap-target"],
  // Unlike mobile-sticky-coverage (see above), this rule's firing proves
  // exactly the criterion: a focused element measured entirely covered by
  // pinned chrome at the moment it held focus, confirmed by stacking order.
  "2.4.11": ["keyboard-focus-obscured"],
};

/* When the citation is expected, in the report's language.
 *
 * Localised here, not in the widget, for the same reason the criterion rows
 * are: the emailed and printed copies carry this text too. The widget looks
 * the value up in its own strings and falls back to it unchanged, so a
 * season written here in German reads correctly inside the German sentence
 * around it ("erscheint voraussichtlich Anfang 2027 im Amtsblatt der EU").
 */
const EXPECTED_FROM: Record<ReportLang, string> = {
  en: "early 2027",
  de: "Anfang 2027",
  es: "principios de 2027",
  fr: "début 2027",
};

// "not-measured" joined after the re-audit found this block carrying the
// exact defect the 2.1 table had just fixed: a dead mobile pass printed
// 2.5.8 "no-issues-found" — a measurement that never happened, on the
// criterion the readiness section exists to warn about.
export type ReadinessStatus = "already-failing" | "no-issues-found" | "needs-review" | "not-measured";

export interface Wcag22CriterionResult extends Wcag22Criterion {
  status: ReadinessStatus;
  findingCount: number;
}

export interface Wcag22Readiness {
  standard: string;
  /** Plain-language note on when this stops being optional. */
  expectedFrom: string;
  criteria: Wcag22CriterionResult[];
  alreadyFailing: number;
  needsReview: number;
  total: number;
  /**
   * 4.1.1 Parsing is removed in WCAG 2.2 as obsolete. If a scan reports it
   * failing today, that particular failure simply stops counting — which is
   * the one piece of unambiguously good news in the change, and worth saying.
   */
  parsingNoLongerCounts: boolean;
}

/**
 * Pure and deterministic, like buildConformance. Reports only what the scan
 * can evidence, and says plainly that the rest needs a person — the same rule
 * the main checklist follows.
 */
/* Which probe failure leaves which 2.2 criterion unmeasured. One entry,
   because only 2.5.8 has coverage "automated" — everything else already
   degrades to needs-review by coverage. */
const CHECK_TO_22: Record<string, string[]> = {
  "phone layout": ["2.5.8"],
};

export function buildWcag22Readiness(
  findings: AccessibilityFinding[],
  // The language travels with the rows for the same reason as the 2.1
  // checklist's: the emailed and printed copies carry them too.
  opts?: { incompleteChecks?: string[]; lang?: ReportLang }
): Wcag22Readiness {
  const countByRule = new Map<string, number>();
  let parsingFailing = false;
  for (const finding of findings) {
    if (finding.category !== "accessibility") continue;
    if (finding.ruleId) countByRule.set(finding.ruleId, (countByRule.get(finding.ruleId) ?? 0) + 1);
    // Permanently false since the AI criterion allow-list: no emitter of a
    // 4.1.1 finding exists anywhere, and the allow-list strips any AI claim
    // to "N/A". Kept because the schema carries the field and an older
    // report replayed from history may still contain one.
    if (normalizeCriterionId(finding.wcagCriterion) === "4.1.1") parsingFailing = true;
  }

  const unmeasured = new Set(
    (opts?.incompleteChecks ?? []).flatMap((check) => CHECK_TO_22[check] ?? [])
  );
  const criteria = WCAG_22_NEW_AA.map((c) => {
    const rules = RULES_EVIDENCING[c.id] ?? [];
    const findingCount = rules.reduce((n, rule) => n + (countByRule.get(rule) ?? 0), 0);
    const status: ReadinessStatus =
      findingCount > 0
        ? "already-failing"
        : unmeasured.has(c.id)
          ? "not-measured"
          : c.coverage === "manual"
            ? "needs-review"
            : "no-issues-found";
    // The official name stays as the standard writes it, as in the 2.1 table.
    const text = wcag22Text(c.id, opts?.lang ?? "en");
    return { ...c, ...(text ?? {}), status, findingCount };
  });

  return {
    standard: "WCAG 2.2 Level AA (EN 301 549 v4.1.1)",
    expectedFrom: EXPECTED_FROM[opts?.lang ?? "en"] ?? EXPECTED_FROM.en,
    criteria,
    alreadyFailing: criteria.filter((c) => c.status === "already-failing").length,
    needsReview: criteria.filter((c) => c.status === "needs-review").length,
    total: criteria.length,
    parsingNoLongerCounts: parsingFailing,
  };
}
