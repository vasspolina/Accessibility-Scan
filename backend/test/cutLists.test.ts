import { describe, expect, it } from "vitest";
import { AI_LIST_LIMIT, cutLists } from "../src/services/aiReview/cutLists.js";
import { readReviewAnswer } from "../src/services/aiReview/reviewPage.js";
import { readFixAnswer, type CodeFix } from "../src/services/aiReview/suggestCodeFix.js";
import { applyAltText } from "../src/services/aiReview/suggestAltText.js";
import type { AccessibilityFinding } from "../src/types/report.js";

/** A list from the model that is far too long is cut. Refusing it would lose
 *  the whole answer, first entries included. */

const TOO_MANY = AI_LIST_LIMIT + 500;
const times = <T>(make: (i: number) => T) => Array.from({ length: TOO_MANY }, (_, i) => make(i));
const finding = (i: number) => ({
  severity: "minor",
  category: "accessibility",
  selector: `p:nth-of-type(${i})`,
  title: `Finding ${i}`,
  description: "d",
  suggestedFix: "s",
  confidence: "high",
});

describe("a list over the limit", () => {
  it("of findings and of notes is cut, and the first ones are kept", () => {
    const { findings, enrichments } = readReviewAnswer({
      findings: times(finding),
      enrichments: times((i) => ({ ruleId: "r", selector: `s${i}`, ageNote: "n" })),
    });
    expect(findings).toHaveLength(AI_LIST_LIMIT);
    expect(findings[0].title).toBe("Finding 0");
    expect(enrichments[0].selector).toBe("s0");
  });

  it("of findings sent as a string is cut too", () => {
    expect(readReviewAnswer({ findings: JSON.stringify(times(finding)) }).findings).toHaveLength(AI_LIST_LIMIT);
  });

  it("of code fixes is cut, and the first one is still used", () => {
    const target = { ruleId: "link-name", selector: "a", elementSnippet: '<a href="/cart"></a>' } as AccessibilityFinding;
    const out = new Map<string, CodeFix>();
    readFixAnswer({ fixes: times((index) => ({ index, canFix: true, fixedHtml: '<a href="/cart">Cart</a>' })) }, [target], out);
    expect([...out.values()].map((f) => f.after)).toEqual(['<a href="/cart">Cart</a>']);
  });

  it("of alt texts is cut, and the first one is still used", () => {
    const image = { ruleId: "image-alt", selector: "img" } as AccessibilityFinding;
    applyAltText({ suggestions: times((index) => ({ index, decorative: false, altText: `Alt ${index}` })) }, [image]);
    expect(image.suggestedAltText).toBe("Alt 0");
  });
});

describe("cutLists", () => {
  it("leaves a short list, other fields and a wrong shape as they were", () => {
    expect(cutLists({ a: [1, 2], b: "x", c: times((i) => i) }, ["a", "b"])).toEqual({ a: [1, 2], b: "x", c: times((i) => i) });
    expect(cutLists(null, ["a"])).toBeNull();
    expect(cutLists("text", ["a"])).toBe("text");
  });

  it("still refuses an answer that is not a list", () => {
    expect(() => readReviewAnswer({ findings: 4 })).toThrow(/schema validation/);
  });
});
