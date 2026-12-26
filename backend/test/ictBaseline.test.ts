import { describe, it, expect, beforeAll } from "vitest";
import path from "node:path";
import { readFileSync } from "node:fs";
import { renderAndScan } from "../src/services/render/renderPage.js";
import { axeToFindings } from "../src/services/merge/mergeFindings.js";
import { evaluateComponents } from "../src/services/components/analyzeComponents.js";
import { evaluateInputChange } from "../src/services/interaction/inputChange.js";
import { evaluateUnreachableFields } from "../src/services/keyboard/unreachableFields.js";
import { evaluateStateContrast } from "../src/services/contrast/stateContrast.js";
import { ictBaselineTestOf } from "../src/services/conformance/ictBaseline.js";
import { normalizeCriterionId } from "../src/services/conformance/wcagCriteria.js";
import type { AccessibilityFinding } from "../src/types/report.js";

const of = (over: Partial<AccessibilityFinding>) =>
  ictBaselineTestOf({ category: "accessibility", wcagLevel: "A", ...over } as AccessibilityFinding);

describe("ictBaselineTestOf", () => {
  it("takes the test from the criterion where a criterion has one test", () => {
    expect(of({ ruleId: "color-contrast", wcagCriterion: "1.4.3", wcagLevel: "AA" })).toBe("8.A");
    expect(of({ ruleId: "form-changes-page", wcagCriterion: "3.2.2" })).toBe("10.C");
  });
  it("takes it from the rule where a criterion is split over several", () => {
    expect(of({ ruleId: "image-alt", wcagCriterion: "1.1.1" })).toBe("6.A");
    expect(of({ ruleId: "label", wcagCriterion: "4.1.2" })).toBe("10.A");
    expect(of({ ruleId: "component-table-no-headers", wcagCriterion: "1.3.1" })).toBe("12.A");
    expect(of({ ruleId: "frame-title", wcagCriterion: "4.1.2", elementSnippet: '<frame src="a.html">' })).toBe("19.A");
    expect(of({ ruleId: "frame-title", wcagCriterion: "4.1.2", elementSnippet: '<iframe src="a.html">' })).toBe("19.B");
  });
  it("names none for a rule it does not know, a criterion newer than WCAG 2.0, AAA, or advice", () => {
    expect(of({ ruleId: "some-new-rule", wcagCriterion: "1.3.1" })).toBeNull();
    expect(of({ ruleId: "reflow-320", wcagCriterion: "1.4.10", wcagLevel: "AA" })).toBeNull();
    expect(of({ ruleId: "link-text-vague", wcagCriterion: "2.4.9", wcagLevel: "AAA" })).toBeNull();
    expect(of({ ruleId: "image-alt", wcagCriterion: "1.1.1", category: "design-clarity" })).toBeNull();
  });
});

interface Case { id: string; name: string; expected: "PASS" | "FAIL"; criterion: string; file: string }
const DIR = path.resolve("test/fixtures/ict-baseline");
const CASES: Case[] = JSON.parse(readFileSync(path.join(DIR, "cases.json"), "utf8"));

/* The federal sample pages (test/fixtures/ict-baseline/README.md). A FAIL
   page must draw a finding under the criterion it was written for, filed
   under the same Baseline test; a PASS page must draw none there. */
describe("the US federal sample pages", () => {
  const found = new Map<string, AccessibilityFinding[]>();

  beforeAll(async () => {
    const queue = [...CASES];
    const worker = async () => {
      for (let c = queue.shift(); c; c = queue.shift()) {
        const r = await renderAndScan("file://" + path.join(DIR, c.file), undefined, 90_000);
        found.set(c.id, [
          ...axeToFindings(r.axe),
          ...evaluateComponents(r.domSignals),
          ...evaluateInputChange(r.inputChange),
          ...evaluateUnreachableFields(r.unreachableFields),
          ...evaluateStateContrast(r.stateContrast, r.axe),
        ]);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  }, 300_000);

  it.each(CASES.map((c) => [c.expected, c.id, c.name, c] as const))("%s %s %s", (expected, id, _name, c) => {
    const onCriterion = (found.get(id) ?? []).filter((f) => f.category === "accessibility" && normalizeCriterionId(f.wcagCriterion) === c.criterion);
    if (expected === "PASS") return expect(onCriterion.map((f) => f.ruleId)).toEqual([]);
    const test = /^TC0?(\d+\.[A-Z])/.exec(id)![1];
    expect(onCriterion.map((f) => ictBaselineTestOf(f))).toContain(test);
  });
});
