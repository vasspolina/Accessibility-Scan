import { describe, it, expect } from "vitest";
import axe from "axe-core";
import { AI_CLAIMABLE_CRITERIA, aiToFindings, wcagLevelFromTags } from "../src/services/merge/mergeFindings.js";
import { WCAG_21_AA_CRITERIA } from "../src/services/conformance/wcagCriteria.js";

describe("wcagLevelFromTags", () => {
  it("returns A for wcag2a", () => {
    expect(wcagLevelFromTags(["cat.text-alternatives", "wcag2a", "wcag111"])).toBe("A");
  });

  it("returns A for wcag21a", () => {
    expect(wcagLevelFromTags(["wcag21a"])).toBe("A");
  });

  it("returns AA for wcag2aa", () => {
    expect(wcagLevelFromTags(["wcag2aa", "wcag1411"])).toBe("AA");
  });

  it("returns AA for wcag21aa", () => {
    expect(wcagLevelFromTags(["wcag21aa"])).toBe("AA");
  });

  it("returns AA for wcag22aa", () => {
    expect(wcagLevelFromTags(["wcag22aa"])).toBe("AA");
  });

  it("returns AAA for wcag2aaa", () => {
    expect(wcagLevelFromTags(["wcag2aaa"])).toBe("AAA");
  });

  it("resolves to the highest level when multiple versions are tagged", () => {
    expect(wcagLevelFromTags(["wcag2aa", "wcag22aa"])).toBe("AA");
    expect(wcagLevelFromTags(["wcag2a", "wcag2aaa"])).toBe("AAA");
    expect(wcagLevelFromTags(["wcag21a", "wcag2aa"])).toBe("AA");
  });

  it("returns undefined for best-practice rules with no numbered WCAG tag", () => {
    expect(wcagLevelFromTags(["cat.semantics", "best-practice"])).toBeUndefined();
  });

  it("returns undefined for an empty tag list", () => {
    expect(wcagLevelFromTags([])).toBeUndefined();
  });

  it("knows every level tag the installed axe uses, but the one for 4.1.1", () => {
    const tags = new Set(axe.getRules().flatMap((r) => r.tags).filter((t) => /^wcag/.test(t) && !/^wcag\d{3,4}$/.test(t)));
    expect([...tags].filter((t) => wcagLevelFromTags([t]) === undefined)).toEqual(["wcag2a-obsolete"]);
  });
});

describe("the AI review may not flip rows it has no evidence for", () => {
  const ai = (wcagCriterion: string | undefined) => ({
    severity: "serious" as const,
    category: "accessibility" as const,
    selector: "div",
    title: "t",
    description: "d",
    suggestedFix: "s",
    confidence: "high" as const,
    wcagCriterion,
  });

  it("keeps a claim its prompt and the registry stand behind, as the canonical id", () => {
    // The re-audit's finding: the raw model string used to pass through, so
    // the reader saw whatever spelling the model chose. Allow-listed claims
    // now collapse to the standard's own number.
    expect(aiToFindings([ai("1.4.1 Use of Color (A)")])[0].wcagCriterion).toBe("1.4.1");
    expect(aiToFindings([ai("3.3.1")])[0].wcagCriterion).toBe("3.3.1");
  });

  it("strips 2.3.1 — one frame cannot evidence three flashes in a second", () => {
    const f = aiToFindings([ai("2.3.1 Three Flashes (A)")])[0];
    expect(f.wcagCriterion).toBe("N/A");
    expect(f.description).toBe("d"); // the observation survives
  });

  it("strips 4.1.3 — the product itself classifies it beyond automated judgement", () => {
    expect(aiToFindings([ai("4.1.3")])[0].wcagCriterion).toBe("N/A");
  });

  it("strips an invented criterion string", () => {
    expect(aiToFindings([ai("9.9.9 Made Up (AAA)")])[0].wcagCriterion).toBe("N/A");
  });

  it("links a claim it keeps to W3C's page on the criterion", () => {
    expect(aiToFindings([ai("1.1.1 Non-text Content (A)")])[0].helpUrl).toBe(
      "https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html"
    );
  });

  it("has a page for every criterion it may claim, named after it", () => {
    expect(Object.keys(AI_CLAIMABLE_CRITERIA)).toHaveLength(11);
    for (const [id, page] of Object.entries(AI_CLAIMABLE_CRITERIA)) {
      const name = WCAG_21_AA_CRITERIA.find((c) => c.id === id)?.name ?? "";
      const slug = name.toLowerCase().replace(/[(),]/g, "").replace(/\s+/g, "-");
      expect(page, id).toBe(slug);
    }
  });

  it("links to nothing when the criterion was refused or there is none", () => {
    expect(aiToFindings([ai("2.3.1")])[0]).not.toHaveProperty("helpUrl");
    expect(aiToFindings([{ ...ai("1.1.1"), category: "design-clarity" as const }])[0]).not.toHaveProperty("helpUrl");
  });
});
