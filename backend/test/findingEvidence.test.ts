import { describe, it, expect } from "vitest";
import { axeNodeEvidence, codeEvidence, withCodeEvidence } from "../src/services/evidence/findingEvidence.js";
import { axeToFindings } from "../src/services/merge/mergeFindings.js";
import { accessibilityFindingSchema } from "../src/types/report.js";
import type { AxeRunResult } from "../src/services/render/renderPage.js";

describe("what a check measured on one element", () => {
  it("states the colours, the ratio and the ratio needed for a contrast failure", () => {
    const lines = axeNodeEvidence("color-contrast", {
      any: [
        {
          id: "color-contrast",
          message: "Element has insufficient color contrast of 3.52",
          data: { fgColor: "#ffffff", bgColor: "#2c9c52", contrastRatio: 3.5234, fontSize: "9.0pt (12px)", fontWeight: "normal", expectedContrastRatio: "4.5:1" },
        },
      ],
    });
    expect(lines).toEqual([
      "Contrast 3.52:1. This text needs 4.5:1.",
      "Text colour #ffffff on background #2c9c52.",
      "Text size 9.0pt (12px), weight normal.",
    ]);
  });

  it("gives the failed checks in axe's words for any other rule, once each", () => {
    const lines = axeNodeEvidence("link-name", {
      any: [
        { id: "has-visible-text", message: "Element does not have text that is visible to screen readers" },
        { id: "aria-label", message: "aria-label attribute does not exist or is empty" },
        { id: "aria-label", message: "aria-label attribute does not exist or is empty" },
      ],
      none: [{ id: "focusable-no-name", message: "Element is in tab order and does not have accessible text" }],
    });
    expect(lines).toEqual([
      "Element is in tab order and does not have accessible text.",
      "Element does not have text that is visible to screen readers.",
      "aria-label attribute does not exist or is empty.",
    ]);
  });

  it("says nothing when axe gave no message", () => {
    expect(axeNodeEvidence("region", { any: [{ id: "region" }] })).toBeUndefined();
    expect(axeNodeEvidence("color-contrast", { any: [{ id: "color-contrast", data: {} }] })).toBeUndefined();
  });

  it("reaches the finding through axeToFindings", () => {
    const axe = {
      testEngine: { name: "axe-core", version: "4" },
      violations: [
        {
          id: "select-name", impact: "critical", tags: ["wcag2a", "wcag412"], description: "d", help: "Select element must have an accessible name", helpUrl: "https://example.org",
          nodes: [{ target: ["select"], html: '<select class="x"><option>A</option></select>', any: [{ id: "implicit-label", message: "Element does not have an implicit (wrapped) <label>" }] }],
        },
      ],
      incomplete: [],
    } as unknown as AxeRunResult;
    const [finding] = withCodeEvidence(axeToFindings(axe));
    expect(finding.measured).toEqual(["Element does not have an implicit (wrapped) <label>."]);
    expect(finding.pin).toBe("no label");
    expect(finding.codeNotes?.[0].mark).toBe("<select>");
    expect(() => accessibilityFindingSchema.parse(finding)).not.toThrow();
  });
});

describe("notes on the captured markup", () => {
  const of = (ruleId: string, elementSnippet: string, measured?: string[]) => codeEvidence({ ruleId, elementSnippet, measured });

  it("marks the opening tag of a link with nothing to name it", () => {
    const e = of("link-name", '<a href="/podcasts/daily"><svg><use href="#i"></use></svg></a>');
    expect(e.pin).toBe("no name");
    expect(e.codeNotes).toEqual([
      { mark: '<a href="/podcasts/daily">', note: "No aria-label, aria-labelledby or title here, and the scan found no text inside the link." },
    ]);
  });

  it("marks an empty naming attribute, and the unnamed image inside", () => {
    const e = of("link-name", '<a href="/" aria-label=""><img src="logo.png"></a>');
    expect(e.codeNotes).toEqual([
      { mark: 'aria-label=""', note: "aria-label is empty, so it names nothing." },
      { mark: '<img src="logo.png">', note: "The image inside has no alt attribute, so it gives no name either." },
    ]);
  });

  it("does not claim a missing attribute when the name is there and fails for another reason", () => {
    expect(of("link-name", '<a href="/" aria-labelledby="gone">x</a>')).toEqual({});
  });

  it("is silent when the snippet was cut inside the opening tag", () => {
    expect(of("image-alt", '<img src="a-very-long-address')).toEqual({});
  });

  it("says no alt only when the tag has none", () => {
    expect(of("image-alt", '<img src="a.jpg">').pin).toBe("no alt");
    expect(of("image-alt", '<img src="a.jpg" alt="  ">').codeNotes?.[0].mark).toBe('alt="  "');
  });

  it("puts the measured contrast on the text", () => {
    const e = of("color-contrast", "<span> Braathen weit hinten </span>", ["Contrast 3.52:1. This text needs 4.5:1.", "x"]);
    expect(e).toEqual({ codeNotes: [{ mark: "Braathen weit hinten", note: "Contrast 3.52:1. This text needs 4.5:1." }], pin: "contrast 3.52:1" });
    expect(of("color-contrast", "<span>text</span>")).toEqual({});
  });

  it("marks the attribute the fault sits in", () => {
    expect(of("aria-hidden-focus", '<div aria-hidden="true">').codeNotes?.[0].mark).toBe('aria-hidden="true"');
    expect(of("meta-viewport", '<meta name="viewport" content="width=device-width, user-scalable=no">').codeNotes?.[0].mark).toBe("user-scalable=no");
    expect(of("tabindex", '<div tabindex="5">').pin).toBe("tabindex 5");
    expect(of("tabindex", '<div tabindex="0">')).toEqual({});
    expect(of("duplicate-id-aria", '<input id="q" type="text">').codeNotes?.[0].mark).toBe('id="q"');
    expect(of("aria-allowed-role", '<ul role="button">').codeNotes?.[0].note).toBe("This role is not allowed on <ul>.");
    expect(of("html-has-lang", "<html>").pin).toBe("no lang");
    expect(of("html-has-lang", '<html lang="">')).toEqual({});
  });

  it("marks the click handler of a mouse-only control", () => {
    const e = of("keyboard-mouse-only", '<div x-on:click="toggle" x-show="! open"></div>');
    expect(e.pin).toBe("mouse only");
    expect(e.codeNotes?.[0].mark).toBe('x-on:click="toggle"');
    expect(of("keyboard-mouse-only", "<div><svg></svg></div>").codeNotes?.[0].mark).toBe("<div>");
    expect(of("keyboard-mouse-only", '<div tabindex="0" onclick="go()">')).toEqual({});
  });

  it("every mark is a piece of the snippet, and rules with no reading of the markup get nothing", () => {
    const snippets = ['<a href="/x"><img src="a.png" alt=""></a>', '<button class="b"><i></i></button>', "<iframe src=\"https://example.org\"></iframe>"];
    for (const [i, rule] of ["link-name", "button-name", "frame-title"].entries()) {
      for (const n of of(rule, snippets[i]).codeNotes ?? []) expect(snippets[i]).toContain(n.mark);
      expect(of(rule, snippets[i]).codeNotes?.length).toBeGreaterThan(0);
    }
    expect(of("region", "<p>Text</p>")).toEqual({});
    expect(codeEvidence({ ruleId: "link-name" })).toEqual({});
  });
});
