import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PageReviewContext } from "../src/services/contextExtraction/extractContext.js";
import { accessibilityReportSchema, type AiFinding } from "../src/types/report.js";

/**
 * The whole pipeline over a page and an AI answer made up here, so no browser
 * and no model: what a refused claim leaves in the report.
 */

const asked: PageReviewContext[] = [];
let answer: { status: string; findings: AiFinding[] } = { status: "completed", findings: [] };

vi.mock("../src/services/aiReview/reviewPage.js", () => ({
  reviewPage: async (context: PageReviewContext) => {
    asked.push(context);
    return { enrichments: [], aiReviewTimeMs: 1, ...answer };
  },
}));
vi.mock("../src/services/markup/validateMarkup.js", () => ({ validateMarkup: async () => [] }));
vi.mock("../src/services/render/renderPage.js", async (original) => ({
  ...(await original<object>()),
  renderAndScan: async () => RENDER,
}));

const RENDER = {
  pageTitle: "Bakery on Main Street",
  finalUrl: "https://bakery.test/",
  ariaSnapshot: "",
  screenshotBase64: "",
  previewShot: null,
  phoneShot: null,
  fullPageScreenshot: null,
  boundingBoxes: {},
  elementScreenshots: {},
  elementBoxes: {},
  frameSelectors: {},
  renderTimeMs: 1,
  phaseMs: {},
  incompleteChecks: [],
  axe: { testEngine: { name: "axe-core", version: "4.14.1" }, violations: [], incomplete: [] },
  typographyBlocks: [],
  dialogKeyboard: [],
  openedPanels: [],
  keyboardNav: { stops: [], mouseOnly: [], reachedEnd: true },
  mobileSignals: {
    viewportWidth: 390,
    documentScrollWidth: 390,
    overflowingElements: [],
    smallTapTargets: [],
    crowdedPairs: [],
    stickyCoverage: { totalPx: 0, viewportHeight: 844, elements: [] },
  },
  darkPatternSignals: {
    consentBanner: null,
    preCheckedOptIns: [],
    confirmshaming: [],
    urgencyClaims: [],
  },
  screenReaderScript: { lines: [], truncated: false },
  screenReaderNames: { lines: [], truncated: false },
  textResizeSignals: { baseline: { clipped: [] }, spacing: { clipped: [] }, zoom: { clipped: [] } },
  readingOrder: { reorderedRows: [] },
  readability: { text: "", lang: "en" },
  userPreferences: { motionIgnoringPreference: [], iconLostInForcedColors: [] },
  formErrors: [
    {
      form: "form",
      formName: "Order",
      native: false,
      requestAttempted: false,
      requiredEmpty: 1,
      newText: ["Invalid entry"],
      markedInvalid: 1,
      linked: 1,
      focusMoved: true,
      announced: true,
    },
  ],
  domSignals: {
    pageTitle: "Bakery on Main Street",
    headingTree: [],
    landmarks: [],
    images: [{ selector: "main > img", alt: "Two loaves of rye on a board", src: "/rye.jpg" }],
    interactiveElements: [],
    forms: [{ selector: "form", fields: [], errorMessages: [] }],
    focusOrderSample: [],
    animatedElements: [],
    respectsReducedMotion: true,
    skipLinks: [],
    linkTexts: [],
    tables: [],
    mediaElements: [],
    mediaEmbeds: [],
    dialogs: [],
    navigation: [],
    pageLinks: [],
    listeners: { motion: false, keyboardGlobal: false, gestures: false, pressWithoutRelease: [], actsOnChange: [] },
    liveRegions: 0,
    titleTooltips: 0,
    unmarkedScripts: 0,
    metaRefreshSeconds: null,
    orientationLock: false,
    overlay: { scriptSrcs: [], markers: [] },
  },
};

const claim = (over: Partial<AiFinding>): AiFinding => ({
  severity: "serious",
  category: "accessibility",
  wcagCriterion: "1.1.1",
  selector: "main > img",
  title: "Bread photo has no alt text",
  description: "People who use a screen reader miss the photo.",
  suggestedFix: "Describe the photo in its alt text.",
  confidence: "high",
  ...over,
});
const INVENTED = claim({});
const UNSURE = claim({ title: "Bread photo may confuse people", confidence: "low" });
const FAIR = claim({ title: "Alt text leaves out the price on the photo" });

async function scan(findings: AiFinding[], status = "completed") {
  answer = { status, findings };
  const { scanUrlToReport } = await import("../src/services/scanPipeline.js");
  return scanUrlToReport("https://bakery.test/", true, undefined, false, undefined, true, undefined, "count-for-site-audit");
}

describe("the AI review in a report", () => {
  beforeEach(() => void (asked.length = 0));

  it("counts the claims it refused, and shows only the one that holds", async () => {
    const report = await scan([INVENTED, UNSURE, FAIR]);
    expect(report.findings.filter((f) => f.source === "ai-review").map((f) => f.title)).toEqual([FAIR.title]);
    expect(report.meta.aiClaimsDropped).toBe(2);
    // The schema strips what it does not know, so this is the field it kept.
    expect(accessibilityReportSchema.parse(JSON.parse(JSON.stringify(report))).meta.aiClaimsDropped).toBe(2);
  });

  it("says none were refused, and says nothing when the review did not run", async () => {
    expect((await scan([FAIR])).meta.aiClaimsDropped).toBe(0);
    expect((await scan([], "skipped_no_api_key")).meta.aiClaimsDropped).toBeUndefined();
  });

  it("does not move the score, whatever the review said", async () => {
    const without = await scan([]);
    expect((await scan([FAIR])).score).toBe(without.score);
    expect((await scan([INVENTED])).score).toBe(without.score);
  });

  it("is shown the words the empty submit brought up", async () => {
    await scan([]);
    expect(asked[0].messagesAfterEmptySubmit).toEqual([{ form: "form", formName: "Order", messages: ["Invalid entry"] }]);
  });
});
