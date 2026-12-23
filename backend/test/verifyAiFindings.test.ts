import { describe, it, expect } from "vitest";
import { dropUnverifiedAiFindings, pageWords, quotedPhrases, rejectionFor } from "../src/services/aiReview/verifyAiFindings.js";
import type { PageReviewContext } from "../src/services/contextExtraction/extractContext.js";
import type { AccessibilityFinding } from "../src/types/report.js";

const context = {
  meta: { url: "https://example.com", pageTitle: "Example", scannedAt: "" },
  headingTree: [{ level: 2, text: "Cookies", selector: "main > h2" }],
  landmarks: [{ role: "main", label: null, selector: "main" }],
  images: [{ selector: "main > article > img", alt: "dekorative Graifk", src: "/a.jpg" }],
  interactiveElements: [
    { type: "button", selector: "form > button:nth-of-type(2)", accessibleName: "Auswahl bestätigen", hasVisibleText: true },
    { type: "a", selector: "main > a", accessibleName: "Zur Datenschutzerklärung", href: "/d", hasVisibleText: true },
  ],
  forms: [
    {
      selector: "form",
      fields: [{ selector: "form > input", type: "checkbox", accessibleLabel: "Statistik" }],
      errorMessages: [],
    },
  ],
  focusOrderSample: [],
  animatedElements: [],
  respectsReducedMotion: true,
  ariaSnapshot: "",
  automatedFindingsSummary: { totalViolations: 0, bySeverity: {}, coveredSelectors: [], findings: [] },
} as unknown as PageReviewContext;
const words = pageWords(context);
const why = (selector: string, title: string, description = "It is unclear.") =>
  rejectionFor({ selector, title, description }, context, words);

describe("AI findings held to the page", () => {
  it("keeps a claim about a listed element that quotes the page's own words", () => {
    expect(why("main > article > img", "Alt text says decorative when it carries content", "The alt text is 'dekorative Graifk'.")).toBeNull();
    expect(why("main > a", "Same link text used twice", "Both links read “Zur Datenschutzerklärung”.")).toBeNull();
  });

  it("drops a selector the scan never listed", () => {
    expect(why("aside > div > p", "Prices are out of order")).toBe("selector");
  });

  // The wrong picture on bundesregierung.de: a claim about checkboxes that
  // carried a button's selector.
  it("drops a claim whose element is of another kind", () => {
    expect(why("form > button:nth-of-type(2)", "Checkbox labels do not match their purpose")).toBe("kind");
    expect(why("form", "Checkbox labels do not match their purpose")).toBeNull();
  });

  it("drops a quotation that is not on the page", () => {
    expect(why("main", "Banner hides the price", "The banner says 'Only 3 left today'.")).toBe("quote");
  });

  it("does not take a missing or spoken word for a quotation", () => {
    expect(quotedPhrases("There is no 'skip to content' link.")).toEqual([]);
    expect(why("main > a", "Link has no purpose", "A screen reader says only 'link'.")).toBeNull();
    expect(quotedPhrases("The page's title and the site's name match.")).toEqual([]);
  });

  it("drops guesses at size, spacing and prominence", () => {
    for (const t of [
      "Checkbox hit areas are small and sit close together",
      "Carousel pause button is easy to miss",
      "Top navigation links are tightly packed with thin dividers",
    ]) expect(why("main", t), t).toBe("opinion");
  });

  it("never touches a measured finding", () => {
    const measured = { source: "automated", selector: "nowhere", description: "'x y z'" } as AccessibilityFinding;
    expect(dropUnverifiedAiFindings([measured], context, words).kept).toEqual([measured]);
  });
});
