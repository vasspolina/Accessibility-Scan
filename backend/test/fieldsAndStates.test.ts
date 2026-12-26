import { describe, it, expect, beforeAll } from "vitest";
import path from "node:path";
import { renderAndScan } from "../src/services/render/renderPage.js";
import { evaluateInputChange, type InputChangeResult } from "../src/services/interaction/inputChange.js";
import { evaluateUnreachableFields } from "../src/services/keyboard/unreachableFields.js";
import { evaluateStateContrast, type StateContrastResult } from "../src/services/contrast/stateContrast.js";
import { evaluateComponents } from "../src/services/components/analyzeComponents.js";
import { evaluateActivation } from "../src/services/interaction/analyzeActivation.js";
import { evaluateKeyboardNav } from "../src/services/keyboard/analyzeKeyboard.js";
import { buildConformance } from "../src/services/conformance/buildConformance.js";
import { buildManualChecks } from "../src/services/manualChecks/buildManualChecks.js";

type Render = Awaited<ReturnType<typeof renderAndScan>>;
const render = (name: string) => renderAndScan("file://" + path.resolve(`public/${name}`), undefined, 90_000);
const noViolations = { violations: [], incomplete: [], testEngine: { name: "axe-core", version: "" } } as unknown as Render["axe"];
const status = (findings: ReturnType<typeof evaluateInputChange>, id: string) =>
  buildConformance(findings).criteria.find((c) => c.id === id)?.status;

describe("evaluateInputChange", () => {
  const result = (over: Partial<InputChangeResult> = {}): InputChangeResult => ({ selector: "#country", kind: "select", label: "Country", change: "page", ...over });

  it("says nothing when nothing changed, and leaves 3.2.2 to a person", () => {
    expect(evaluateInputChange(undefined)).toEqual([]);
    expect(evaluateInputChange([])).toEqual([]);
    expect(status([], "3.2.2")).toBe("needs-review");
  });

  it("gives one finding, naming the field and what it did", () => {
    const [finding, ...rest] = evaluateInputChange([result({ change: "focus", focusWentTo: "Submit" }), result({ selector: "#b" })]);
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({ ruleId: "form-changes-page", wcagCriterion: "3.2.2", wcagLevel: "A", selector: "#country" });
    expect(finding.description).toContain('Choosing an option in "Country" moved the keyboard to "Submit"');
    expect(status([finding], "3.2.2")).toBe("failed");
  });
});

describe("evaluateUnreachableFields", () => {
  it("counts the fields and names up to three", () => {
    expect(evaluateUnreachableFields([])).toEqual([]);
    const [one] = evaluateUnreachableFields([{ selector: "#city", label: "City" }]);
    expect(one).toMatchObject({ ruleId: "keyboard-field-skipped", wcagCriterion: "2.1.1" });
    expect(one.description).toContain('It is "City".');
    const [two] = evaluateUnreachableFields([{ selector: "#a", label: "City" }, { selector: "#b", label: "Area code" }]);
    expect(two.description).toContain('2 form fields that are on screen and working');
    expect(two.description).toContain('They are "City" and "Area code".');
  });
});

describe("evaluateStateContrast", () => {
  const seen = (over: Partial<StateContrastResult> = {}): StateContrastResult => ({ selector: "h2", state: "hover", text: "Offers", ratio: 2.4, needed: 4.5, ...over });

  it("gives one finding with the measurement", () => {
    const [finding, ...rest] = evaluateStateContrast([seen(), seen({ state: "focus" }), seen({ selector: "a" })], noViolations);
    expect(rest).toEqual([]);
    expect(finding.description).toContain("while the pointer is on it. It measures 2.4 to 1 and needs 4.5 to 1.");
    expect(finding.description).toContain("1 more piece of text");
  });

  it("leaves out text the resting page already failed", () => {
    const atRest = { ...noViolations, violations: [{ id: "color-contrast", nodes: [{ target: ["h2"] }] }] } as unknown as Render["axe"];
    expect(evaluateStateContrast([seen()], atRest)).toEqual([]);
  });
});

describe("qa-fields.html", () => {
  let r: Render;
  beforeAll(async () => { r = await render("qa-fields.html"); }, 120_000);

  it("finds the field Tab skips", () => {
    expect(r.keyboardNav.truncated).toBeFalsy();
    expect(r.unreachableFields).toEqual([{ selector: "#city", label: "City" }]);
  });
  it("finds the list that leaves the page and the radio button that opens a window", () => {
    expect(r.inputChange?.map(({ selector, change }) => [selector, change])).toEqual([["#country", "page"], ["#post", "window"]]);
  });
  it("finds the heading that fades under the pointer", () => {
    expect(evaluateStateContrast(r.stateContrast, r.axe)[0]?.description).toContain('"Free delivery this week"');
  });
});

describe("qa-fields-good.html", () => {
  let r: Render;
  beforeAll(async () => { r = await render("qa-fields-good.html"); }, 120_000);

  it("raises none of the three", () => {
    expect(r.unreachableFields).toEqual([]);
    expect(r.inputChange).toEqual([]);
    expect(evaluateStateContrast(r.stateContrast, r.axe)).toEqual([]);
  });
});

describe("qa-structure-good.html", () => {
  let r: Render;
  beforeAll(async () => { r = await render("qa-structure-good.html"); }, 120_000);

  it("reads the skip link, the menu names and the layout table for what they are", () => {
    expect(r.domSignals.skipLinks).toMatchObject([{ text: "Go to main content", targetExists: true }]);
    expect(r.domSignals.landmarks.filter((l) => l.role === "navigation" || l.role === "nav").map((l) => l.label)).toEqual(["Shop", "Help"]);
    const rules = evaluateComponents(r.domSignals).map((f) => f.ruleId);
    for (const id of ["component-skip-link", "component-skip-link-dead", "component-nav-labels", "component-table-no-headers"]) expect(rules).not.toContain(id);
  });
  it("does not take a focus colour for an opened panel", () => {
    expect(evaluateActivation(r.activation)).toEqual([]);
  });
});

describe("qa-no-form.html", () => {
  let r: Render;
  beforeAll(async () => { r = await render("qa-no-form.html"); }, 120_000);
  const targetsOf = (id: string) =>
    buildManualChecks({
      url: r.finalUrl, dom: r.domSignals, keyboard: r.keyboardNav, captchas: r.captchas,
      statedFaults: new Map([["#letters", new Set(["1.4.10"])]]),
    }).find((c) => c.id === id)?.targets.map((t) => t.selector);

  it("writes the form checks for fields that sit beside a button in no form", () => {
    expect(r.domSignals.forms).toEqual([]);
    expect(r.domSignals.looseForms?.map((f) => f.selector)).toContain("#sign-up");
    expect(targetsOf("form-errors")?.[0]).toBe("#sign-up");
    const fields = r.domSignals.looseForms?.flatMap((f) => f.fields.map((x) => x.selector));
    for (const id of ["#lang", "#find", "#sort"]) expect(fields).not.toContain(id);
  });
  it("lists both CAPTCHAs, whatever else is wrong with the picture", () => {
    expect(targetsOf("captcha")).toEqual(["#letters", "#sound"]);
  });
  it("calls a video mouse-only where nothing else plays it, and nowhere else", () => {
    expect(r.keyboardNav.mouseOnly.map((m) => m.selector)).toEqual(["#clip"]);
  });
});

describe("qa-pinned-later.html", () => {
  it("sees focus go under a bar that was not pinned when the walk began", async () => {
    const r = await render("qa-pinned-later.html");
    expect(r.keyboardNav.stops.some((s) => s.obscured?.coveredBy === "#offer")).toBe(true);
    expect(evaluateKeyboardNav(r.keyboardNav).map((f) => f.wcagCriterion)).toContain("2.4.11");
  }, 120_000);
});
