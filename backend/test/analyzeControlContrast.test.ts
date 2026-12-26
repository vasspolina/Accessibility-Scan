import { describe, it, expect } from "vitest";
import {
  evaluateControlContrast as evaluate,
  type ControlBoundarySample,
} from "../src/services/contrast/analyzeControlContrast.js";

function sample(overrides: Partial<ControlBoundarySample> = {}): ControlBoundarySample {
  return {
    selector: "input",
    snippet: "<input>",
    tag: "input",
    borderColor: "rgb(118, 118, 118)", // the UA default — 3.94:1 on white
    borderWidth: 1,
    backgroundColor: "rgb(255, 255, 255)",
    fillHasImage: false,
    surfaceStack: ["rgb(255, 255, 255)"],
    surfaceHasImage: false,
    showsContent: false,
    disabled: false,
    ...overrides,
  };
}

const evaluateControlContrast = (samples: ControlBoundarySample[]) => evaluate({ samples, limitReached: false });

describe("1.4.11: control boundaries the criterion is actually about", () => {
  it("flags a border measured below 3:1 against its surface", () => {
    // #ddd on white is about 1.35:1 — visible enough to prove a boundary was
    // intended, nowhere near visible enough to serve as one.
    const f = evaluateControlContrast([sample({ borderColor: "rgb(221, 221, 221)" })]);
    expect(f).toHaveLength(1);
    expect(f[0].wcagCriterion).toBe("1.4.11");
    expect(f[0].ruleId).toBe("control-faint-boundary");
  });

  it("one card for a whole form of faint borders", () => {
    const faint = { borderColor: "rgb(221, 221, 221)" };
    const f = evaluateControlContrast([
      sample({ ...faint, selector: "input.a" }),
      sample({ ...faint, selector: "input.b" }),
      sample({ ...faint, selector: "select.c" }),
    ]);
    expect(f).toHaveLength(1);
    expect(f[0].description).toContain("3 form controls");
  });

  it("passes a border at or above 3:1", () => {
    expect(evaluateControlContrast([sample()])).toEqual([]); // 3.94:1
  });

  it("judges against the better surface, like the focus ring", () => {
    // Faint against the page, clear against the control's own dark fill.
    const f = evaluateControlContrast([
      sample({ borderColor: "rgb(230, 230, 230)", backgroundColor: "rgb(20, 20, 20)" }),
    ]);
    expect(f).toEqual([]);
  });

  it("does not judge the no-boundary cases: transparent, matching, disabled", () => {
    expect(evaluateControlContrast([sample({ borderColor: "rgba(0, 0, 0, 0)" })])).toEqual([]);
    expect(evaluateControlContrast([sample({ borderColor: "rgb(255, 255, 255)" })])).toEqual([]);
    expect(
      evaluateControlContrast([sample({ borderColor: "rgb(221, 221, 221)", disabled: true })])
    ).toEqual([]);
  });

  it("an absent sample set is a dead probe, not a clean page", () => {
    expect(evaluate(undefined)).toEqual([]);
  });
});

describe("1.4.11: what the border is seen against", () => {
  const NAVY = "rgb(7, 4, 82)";
  const TINT = "rgba(255, 255, 255, 0.1)";
  const NO_FILL = "rgba(0, 0, 0, 0)";

  it("judges a see-through panel by the page under it", () => {
    // The panel's own channels are white. Read without its alpha, this pale
    // border measured 2.2:1 and a clearly visible field was carded.
    const onNavy = { surfaceStack: [TINT, NAVY], backgroundColor: NO_FILL };
    expect(evaluateControlContrast([sample({ ...onNavy, borderColor: "rgb(170, 170, 210)" })])).toEqual([]);
    // And a border close to the navy is a fault that reading missed.
    const f = evaluateControlContrast([sample({ ...onNavy, borderColor: "rgb(60, 58, 125)" })]);
    expect(f.map((x) => x.ruleId)).toEqual(["control-faint-boundary"]);
  });

  it("falls back to the white a browser paints when nothing is opaque", () => {
    const f = evaluateControlContrast([sample({ surfaceStack: [], borderColor: "rgb(221, 221, 221)" })]);
    expect(f).toHaveLength(1);
  });

  it("claims nothing over a gradient, a picture or a colour it cannot read", () => {
    const faint = { borderColor: "rgb(221, 221, 221)" };
    expect(evaluateControlContrast([sample({ ...faint, surfaceHasImage: true })])).toEqual([]);
    expect(evaluateControlContrast([sample({ ...faint, fillHasImage: true })])).toEqual([]);
    expect(evaluateControlContrast([sample({ ...faint, surfaceStack: ["oklch(0.97 0 0)"] })])).toEqual([]);
    expect(evaluateControlContrast([sample({ ...faint, backgroundColor: "oklch(0.97 0 0)" })])).toEqual([]);
  });

  it("lets a fill that stands out from the page mark the control", () => {
    // Blue on white is about 5:1. The line round it is between the two and
    // under 3:1 against both, and the field is plain to see all the same.
    const f = evaluateControlContrast([
      sample({ backgroundColor: "rgb(37, 99, 235)", borderColor: "rgb(147, 197, 253)" }),
    ]);
    expect(f).toEqual([]);
  });
});

describe("1.4.11: a button that shows its own content needs no border", () => {
  const faint = { borderColor: "rgb(221, 221, 221)" };

  it("leaves out a labelled button and keeps the input with the same border", () => {
    const button = sample({ ...faint, tag: "button", selector: "button.save", showsContent: true });
    expect(evaluateControlContrast([button])).toEqual([]);
    const f = evaluateControlContrast([button, sample({ ...faint, selector: "input.name" })]);
    expect(f).toHaveLength(1);
    expect(f[0].selector).toBe("input.name");
    expect(f[0].description).toMatch(/^A form control draws its border/);
  });

  it("still judges a button with nothing in it", () => {
    expect(evaluateControlContrast([sample({ ...faint, tag: "button" })])).toHaveLength(1);
  });
});
