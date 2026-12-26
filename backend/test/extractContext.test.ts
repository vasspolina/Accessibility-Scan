import { describe, expect, it } from "vitest";
import { extractContext } from "../src/services/contextExtraction/extractContext.js";
import { dropUnverifiedAiFindings, pageWords } from "../src/services/aiReview/verifyAiFindings.js";
import type { FormErrorProbe } from "../src/services/interaction/openAndMeasure.js";
import type { RenderResult } from "../src/services/render/renderPage.js";
import type { AccessibilityFinding } from "../src/types/report.js";

/**
 * A form's error words are not on the page at load. The empty submit brings
 * them up, and without them the AI review had nothing to judge 3.3.3 by.
 */

const probe = (over: Partial<FormErrorProbe>): FormErrorProbe => ({
  form: "#signup > form",
  formName: "Newsletter",
  native: false,
  requestAttempted: false,
  requiredEmpty: 1,
  newText: [],
  markedInvalid: 0,
  linked: 0,
  focusMoved: false,
  announced: false,
  ...over,
});

const contextFor = (formErrors?: FormErrorProbe[]) =>
  extractContext("https://example.com", {
    pageTitle: "Example",
    ariaSnapshot: "",
    formErrors,
    axe: { violations: [], incomplete: [] },
    domSignals: {
      headingTree: [],
      landmarks: [],
      images: [],
      interactiveElements: [],
      forms: [{ selector: "main > div > form", fields: [], errorMessages: [] }],
      focusOrderSample: [],
      animatedElements: [],
      respectsReducedMotion: true,
    },
  } as unknown as RenderResult);

describe("the words an empty submit brings up", () => {
  it("reach the review under the form they came from", () => {
    expect(contextFor([probe({ newText: ["Invalid entry", "Check the form"] })]).messagesAfterEmptySubmit).toEqual([
      { form: "#signup > form", formName: "Newsletter", messages: ["Invalid entry", "Check the form"] },
    ]);
  });

  it("include what an alert() said", () => {
    expect(contextFor([probe({ formName: "", dialog: "Wrong input" })]).messagesAfterEmptySubmit).toEqual([
      { form: "#signup > form", messages: [], alertMessage: "Wrong input" },
    ]);
  });

  it("are absent when no form answered or none was tried", () => {
    expect(contextFor([probe({ native: true })])).not.toHaveProperty("messagesAfterEmptySubmit");
    expect(contextFor(undefined)).not.toHaveProperty("messagesAfterEmptySubmit");
  });

  it("can be quoted by an AI finding, and words nobody saw cannot", () => {
    const context = contextFor([probe({ newText: ["Invalid entry"] })]);
    const claim = (description: string, selector = "#signup > form") =>
      ({ source: "ai-review", category: "accessibility", wcagCriterion: "3.3.3", selector, title: "Error message gives no way to fix it", description }) as AccessibilityFinding;
    const seen = claim("The form says 'Invalid entry' and stops there.");
    const seenOnTheOtherPath = claim("The form says 'Invalid entry' and stops there.", "main > div > form");
    const unseen = claim("The form says 'Something went wrong' and stops there.");
    const { kept, dropped } = dropUnverifiedAiFindings([seen, seenOnTheOtherPath, unseen], context, pageWords(context));
    expect(kept).toEqual([seen, seenOnTheOtherPath]);
    expect(dropped.map((d) => d.why)).toEqual(["quote"]);
  });
});
