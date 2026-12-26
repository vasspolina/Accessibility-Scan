import type { AccessibilityFinding } from "../../types/report.js";
import { normalizeCriterionId } from "./wcagCriteria.js";

// The ICT Testing Baseline for Web, version 3.1 (April 2024): the tests US
// federal agencies use to decide whether web content meets Section 508.
// https://ictbaseline.access-board.gov/web-baselines/
//
// Of WCAG, Section 508 takes in version 2.0 at A and AA only, so a finding under a criterion
// WCAG 2.1 or 2.2 added has no Baseline test and gets none here.
//
// The scanner is compared with the Baseline's expected results in
// test/ictBaseline.test.ts, using the sample pages GSA publishes for that.

export const ICT_BASELINE_VERSION = "3.1";

/** Criteria with exactly one Baseline test: the criterion names the test. */
const BY_CRITERION: Record<string, string> = {
  "1.2.2": "17.D",
  "1.2.3": "17.G",
  "1.2.4": "17.F",
  "1.2.5": "17.E",
  "1.3.2": "18.B",
  "1.3.3": "7.B",
  "1.4.1": "7.A",
  "1.4.2": "21.D",
  "1.4.3": "8.A",
  "1.4.4": "22.A",
  "1.4.5": "6.D",
  "2.1.1": "1.A",
  "2.1.2": "1.B",
  "2.2.1": "21.A",
  "2.3.1": "9.A",
  "2.4.1": "4.A",
  "2.4.2": "11.A",
  "2.4.3": "2.B",
  "2.4.4": "14.A",
  "2.4.5": "23.A",
  "2.4.7": "2.A",
  "3.1.1": "15.A",
  "3.1.2": "15.B",
  "3.2.1": "2.C",
  "3.2.2": "10.C",
  "3.2.3": "4.B",
  "3.2.4": "4.C",
  "3.3.1": "10.D",
  "3.3.2": "10.E",
  "3.3.3": "10.F",
  "3.3.4": "10.G",
};

/* 1.1.1, 1.2.1, 1.3.1, 2.2.2, 2.4.6 and 4.1.2 are each split over several
   tests, so there the rule decides. A rule missing from this table gets no
   test: naming the wrong one would send a federal tester to the wrong page. */
const BY_RULE: Record<string, string> = {
  "image-alt": "6.A",
  "input-image-alt": "6.A",
  "role-img-alt": "6.A",
  "svg-img-alt": "6.A",
  "object-alt": "6.A",
  "area-alt": "6.A",
  "sr-filename-alt": "6.A",
  "button-name": "5.A",
  "summary-name": "5.A",
  "aria-command-name": "5.A",
  "aria-roles": "5.B",
  "aria-deprecated-role": "5.B",
  "aria-required-attr": "5.C",
  "aria-conditional-attr": "5.C",
  "activation-stale-state": "5.C",
  label: "10.A",
  "select-name": "10.A",
  "input-button-name": "10.A",
  "aria-input-field-name": "10.A",
  "aria-toggle-field-name": "10.A",
  "sr-vague-button-name": "10.B",
  "td-has-header": "12.B",
  "td-headers-attr": "12.B",
  "th-has-data-cells": "12.B",
  "component-table-no-headers": "12.A",
  "p-as-heading": "13.B",
  list: "13.D",
  listitem: "13.D",
  "definition-list": "13.D",
  dlitem: "13.D",
  "link-name": "14.A",
  "frame-title": "19.B",
  "frame-title-unique": "19.B",
  marquee: "21.B",
  blink: "21.B",
  "motion-marquee": "21.B",
  "motion-autoplay-media": "21.B",
  "motion-infinite-no-reduced-motion": "21.B",
};

/** The Baseline test a finding fails, as "6.A", or null where there is none. */
export function ictBaselineTestOf(
  f: Pick<AccessibilityFinding, "category" | "ruleId" | "wcagCriterion" | "wcagLevel" | "elementSnippet">
): string | null {
  if (f.category !== "accessibility" || f.wcagLevel === "AAA") return null;
  const criterion = normalizeCriterionId(f.wcagCriterion);
  if (!criterion) return null;
  if (f.ruleId === "frame-title" && /^<frame\b/i.test(f.elementSnippet ?? "")) return "19.A";
  return (f.ruleId && BY_RULE[f.ruleId]) || BY_CRITERION[criterion] || null;
}
