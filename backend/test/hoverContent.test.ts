import { describe, it, expect, beforeAll } from "vitest";
import path from "node:path";
import { renderAndScan } from "../src/services/render/renderPage.js";
import { evaluateHoverContent, type HoverContentResult } from "../src/services/interaction/hoverContent.js";
import { buildConformance } from "../src/services/conformance/buildConformance.js";

const result = (over: Partial<HoverContentResult> = {}): HoverContentResult => ({
  selector: "#products",
  text: "Products",
  trigger: "hover",
  content: "Kettles Teapots",
  covered: "Each kettle is tested",
  outcome: "stays-open",
  ...over,
});

describe("evaluateHoverContent", () => {
  it("says nothing when the pass did not run, or when what opened could be closed", () => {
    expect(evaluateHoverContent(undefined)).toEqual([]);
    expect(evaluateHoverContent([result({ outcome: "closed" })])).toEqual([]);
  });

  it("does not turn an open question into a finding", () => {
    expect(evaluateHoverContent([result({ outcome: "undecided" })])).toEqual([]);
  });

  it("gives one finding for the page, naming the control and what was covered", () => {
    const [finding, ...rest] = evaluateHoverContent([result(), result({ selector: "#term" })]);
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({ ruleId: "hover-content-stays-open", wcagCriterion: "1.4.13", wcagLevel: "AA", selector: "#products" });
    expect(finding.description).toContain('"Products"');
    expect(finding.description).toContain('"Each kettle is tested"');
    expect(finding.description).toContain("2 controls");
  });

  it("fails 1.4.13 in the table when seen, and leaves it to a person when not", () => {
    const row = (findings: ReturnType<typeof evaluateHoverContent>) =>
      buildConformance(findings).criteria.find((c) => c.id === "1.4.13")?.status;
    expect(row(evaluateHoverContent([result()]))).toBe("failed");
    expect(row([])).toBe("needs-review");
  });
});

async function hoverOn(name: string) {
  const r = await renderAndScan("file://" + path.resolve(`public/${name}`), undefined, 90_000);
  return r.hoverContent;
}

describe("qa-hover-content.html: panels Escape does not close", () => {
  let results: HoverContentResult[] | undefined;
  beforeAll(async () => {
    results = await hoverOn("qa-hover-content.html");
  }, 120_000);

  it("proves the menu link and the plain-text tooltip, and leaves the button and the toggle link open", () => {
    const outcome = Object.fromEntries((results ?? []).map((r) => [r.selector, r.outcome]));
    expect(outcome).toEqual({ "#products": "stays-open", "#term": "stays-open", "#info": "undecided", "#account": "undecided" });
  });
});

describe("qa-hover-content-good.html: the same parts, built right", () => {
  let results: HoverContentResult[] | undefined;
  beforeAll(async () => {
    results = await hoverOn("qa-hover-content-good.html");
  }, 120_000);

  it("sees the menu and the tooltip close, and reports no failure", () => {
    expect((results ?? []).map((r) => r.selector)).toEqual(expect.arrayContaining(["#products", "#term"]));
    expect(evaluateHoverContent(results)).toEqual([]);
  });

  it("claims nothing about a tooltip over empty space or a notice that stays", () => {
    const seen = (results ?? []).map((r) => r.selector);
    expect(seen).not.toContain("#clear");
    expect(seen).not.toContain("#stay");
  });
});
