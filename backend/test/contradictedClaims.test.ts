import { describe, expect, it } from "vitest";
import { contradictionFor, SETTLED_CLAIMS, type MeasuredPage } from "../src/services/aiReview/contradictedClaims.js";
import { dropUnverifiedAiFindings, pageWords } from "../src/services/aiReview/verifyAiFindings.js";
import type { PageReviewContext } from "../src/services/contextExtraction/extractContext.js";
import type { AccessibilityFinding } from "../src/types/report.js";

/**
 * The faults a model invents most, each beside the signal that disproves it,
 * and each beside the same words on a page where they are true.
 */

const RING = {
  outlineStyle: "solid",
  outlineWidth: "2px",
  outlineColor: "rgb(0, 0, 0)",
  boxShadow: "none",
  backgroundColor: "rgb(255, 255, 255)",
  borderColor: "rgb(0, 0, 0)",
  backdropColor: "rgb(255, 255, 255)",
};
const BARE = { ...RING, outlineStyle: "none", outlineWidth: "0px" };
const stop = (selector: string, focused = RING) => ({ selector, tag: "a", focused, unfocused: BARE });

/** A page with nothing wrong with it. */
function page() {
  return {
    domSignals: {
      pageTitle: "Bakery on Main Street",
      images: [
        { selector: "main > img", alt: "Two loaves of rye on a board", src: "/rye.jpg" },
        { selector: "main > a > img", alt: "Opening hours", src: "/hours.png" },
      ],
      landmarks: [
        { role: "nav", label: null, selector: "nav" },
        { role: "main", label: null, selector: "main" },
      ],
      skipLinks: [{ selector: "body > a", href: "#main", text: "Skip to main content", targetExists: true }],
      interactiveElements: [
        { type: "button", selector: "header > button", accessibleName: "Open the menu", hasVisibleText: false },
        { type: "link", selector: "nav > a", accessibleName: "Prices", hasVisibleText: true, href: "/prices" },
      ],
      forms: [
        {
          selector: "form",
          fields: [
            { selector: "form > input", type: "email", accessibleLabel: "Email address", hasProgrammaticLabel: true, placeholder: null },
            { selector: "form > textarea", type: "textarea", accessibleLabel: null, hasProgrammaticLabel: true, placeholder: "Write here" },
          ],
          errorMessages: [],
        },
      ],
      tables: [{ selector: "table", rows: 3, cols: 3, hasHeaderCells: true, hasCaption: true, textCells: 6 }],
      mediaElements: [{ selector: "video", tag: "video", trackKinds: ["captions"], muted: false, hasControls: true, label: "" }],
      mediaEmbeds: [],
      dialogs: [{ selector: "dialog", hasAccessibleName: true }],
    },
    screenReaderNames: {
      truncated: false,
      lines: [
        { kind: "link", selector: "body > a", text: "link, “Skip to main content”" },
        { kind: "button", selector: "header > button", text: "button, “Open the menu”" },
        { kind: "landmark", selector: "nav", text: "navigation landmark" },
        { kind: "link", selector: "nav > a", text: "link, “Prices”" },
        { kind: "landmark", selector: "main", text: "main landmark" },
        { kind: "heading", selector: "h1", text: "heading level 1, “Fresh bread every day”" },
        { kind: "heading", selector: "h2", text: "heading level 2, “Where we are”" },
        { kind: "frame", selector: "iframe", text: "frame, “Map of the shop”" },
        { kind: "table", selector: "table", text: "table, “Opening hours”, 3 rows, 3 columns" },
        { kind: "field", selector: "form > input", text: "edit field, “Email address”" },
        { kind: "field", selector: "form > textarea", text: "edit field, “Your order”" },
      ],
    },
    axe: { testEngine: { name: "axe-core", version: "" }, violations: [], incomplete: [] },
    keyboardNav: { stops: [stop("body > a"), stop("header > button"), stop("nav > a")], mouseOnly: [], reachedEnd: true },
    readability: { text: "", lang: "de-de" },
  };
}
type Page = ReturnType<typeof page>;

/** Asks about one claim, on the good page or on one changed for the case. */
function ask(selector: string, title: string, wcagCriterion = "4.1.2", change?: (p: Page) => void, description = "People who use a screen reader miss it.") {
  const p = page();
  change?.(p);
  return contradictionFor(
    { selector, title, description, category: "accessibility", wcagCriterion },
    p as unknown as MeasuredPage
  );
}

interface Case {
  claim: string;
  selector: string;
  criterion?: string;
  titles: string[];
  /** Makes the same words true of the page, or no longer disproved by it. */
  makeTrue: (p: Page) => void;
}

const line = (p: Page, selector: string) => p.screenReaderNames.lines.find((l) => l.selector === selector)!;

const CASES: Case[] = [
  {
    claim: "an image has no alt text",
    selector: "main > img",
    criterion: "1.1.1",
    titles: ["Bread photo has no alt text", "Missing alt text on the bread photo", "Bread photo's alt text is missing", "Bread photo has an empty alt attribute", "Photos have no alt text"],
    makeTrue: (p) => ((p.domSignals.images[0].alt as string | null) = null),
  },
  {
    claim: "an element has no name or label",
    selector: "form > input",
    criterion: "1.3.1",
    titles: ["Email field has no label", "Email field is missing a label", "No label on the email field", "Unlabelled email field", "Email field is announced as just 'edit field'"],
    makeTrue: (p) => {
      Object.assign(p.domSignals.forms[0].fields[0], { accessibleLabel: null, hasProgrammaticLabel: false });
    },
  },
  {
    claim: "an element has no name or label",
    selector: "header > button",
    titles: ["Menu button has no accessible name", "Menu button has no label", "Menu button is unlabelled", "Menu button is heard as only “button”"],
    makeTrue: (p) => {
      p.domSignals.interactiveElements[0].accessibleName = "";
      line(p, "header > button").text = "button, unlabelled";
    },
  },
  {
    claim: "an element has no name or label",
    selector: "nav > a",
    criterion: "2.4.4",
    titles: ["Prices link has no text", "Navigation link has no name for screen readers"],
    // The name was read off text axe does not count as a name.
    makeTrue: (p) => p.axe.violations.push({ id: "link-name", nodes: [{ target: ["a"], html: "" }] } as never),
  },
  {
    claim: "an element has no name or label",
    selector: "dialog",
    titles: ["Newsletter dialog has no accessible name", "Newsletter dialog has no title"],
    makeTrue: (p) => (p.domSignals.dialogs[0].hasAccessibleName = false),
  },
  {
    claim: "a frame has no title",
    selector: "iframe",
    titles: ["Map frame has no title", "Map iframe is missing a title"],
    makeTrue: (p) => (line(p, "iframe").text = "frame, unlabelled"),
  },
  {
    claim: "the page has no title",
    selector: "body",
    titles: ["Page has no title", "Missing page title", "Page title is not set"],
    makeTrue: (p) => (p.domSignals.pageTitle = ""),
  },
  {
    claim: "the page has no language",
    selector: "html",
    titles: ["Page has no language set", "Page language is not declared", "Missing lang attribute", "Page does not say what language it is in", "No page language declared"],
    makeTrue: (p) => (p.readability.lang = ""),
  },
  {
    claim: "the page has no headings",
    selector: "body",
    criterion: "1.3.1",
    titles: ["Page has no headings", "No headings on the page"],
    makeTrue: (p) => (p.screenReaderNames.lines = p.screenReaderNames.lines.filter((l) => l.kind !== "heading")),
  },
  {
    claim: "the page has no main heading",
    selector: "body",
    criterion: "1.3.1",
    titles: ["Page has no main heading", "Page is missing an H1", "No level 1 heading on the page"],
    makeTrue: (p) => (line(p, "h1").text = "heading level 3, “Fresh bread every day”"),
  },
  {
    claim: "heading levels are skipped",
    selector: "h2",
    criterion: "1.3.1",
    titles: ["Heading levels skip from H1 to H3", "Headings jump a level", "Page skips a heading level"],
    makeTrue: (p) => (line(p, "h2").text = "heading level 3, “Where we are”"),
  },
  {
    claim: "the page has no skip link",
    selector: "nav",
    criterion: "N/A",
    titles: ["Page has no skip link", "No skip link at the top of the page", "Missing skip-to-content link", "No way to skip the menu"],
    makeTrue: (p) => (p.domSignals.skipLinks[0].targetExists = false),
  },
  {
    claim: "the page has no landmarks",
    selector: "body",
    criterion: "1.3.1",
    titles: ["Page has no landmarks", "Page has no main landmark", "No navigation landmark on the page"],
    makeTrue: (p) => (p.domSignals.landmarks = []),
  },
  {
    claim: "a table has no header cells",
    selector: "table",
    criterion: "1.3.1",
    titles: ["Hours table has no header cells", "Hours table has no headers"],
    makeTrue: (p) => (p.domSignals.tables[0].hasHeaderCells = false),
  },
  {
    claim: "a table has no caption",
    selector: "table",
    criterion: "1.3.1",
    titles: ["Hours table has no caption"],
    makeTrue: (p) => (line(p, "table").text = "table, 3 rows, 3 columns"),
  },
  {
    claim: "a video has no captions",
    selector: "video",
    criterion: "N/A",
    titles: ["Baking video has no captions", "Captions are missing from the baking video"],
    makeTrue: (p) => (p.domSignals.mediaElements[0].trackKinds = ["descriptions"]),
  },
  {
    claim: "playing media has no pause control",
    selector: "video",
    criterion: "2.2.2",
    titles: ["Baking video has no pause button", "Baking video cannot be paused", "Baking video plays with no way to stop it"],
    makeTrue: (p) => (p.domSignals.mediaElements[0].hasControls = false),
  },
  {
    claim: "a control cannot be reached with the keyboard",
    selector: "header > button",
    criterion: "N/A",
    titles: ["Open button can't be reached with the keyboard", "Round button is not keyboard focusable"],
    makeTrue: (p) => (p.keyboardNav.stops = [stop("body > a")]),
  },
  {
    claim: "keyboard focus is not shown",
    selector: "nav > a",
    criterion: "N/A",
    titles: ["Prices link has no visible focus indicator", "Page has no focus outline", "Prices link lacks a focus ring"],
    makeTrue: (p) => (p.keyboardNav.stops[2] = stop("nav > a", BARE)),
  },
];

describe("claims the page disproves", () => {
  for (const c of CASES) {
    for (const title of c.titles) {
      it(`drops “${title}” where the page has it`, () => {
        expect(ask(c.selector, title, c.criterion)).toBe(c.claim);
      });
      it(`keeps “${title}” where it is true`, () => {
        expect(ask(c.selector, title, c.criterion, c.makeTrue)).toBeNull();
      });
    }
  }

  it("has a case for every rule", () => {
    expect([...new Set(CASES.map((c) => c.claim))].sort()).toEqual([...SETTLED_CLAIMS].sort());
  });
});

describe("doubt keeps the finding", () => {
  const kept = (...args: Parameters<typeof ask>) => expect(ask(...args), args[1]).toBeNull();

  it("a judgement on something that is there", () => {
    kept("main > img", "Bread photo has no useful alt text", "1.1.1");
    kept("main > img", "Alt text does not describe the bread", "1.1.1");
    kept("nav > a", "Prices link has no clear purpose", "2.4.4");
    kept("body", "Page has no descriptive title");
    kept("nav > a", "Prices link has no clear focus indicator");
  });

  it("a title that says more than one thing", () => {
    kept("form > input", "Email field has no label, only grey text", "1.3.1");
    kept("body", "Page has no headings, only bold text", "1.3.1");
    kept("main > img", "Bread photo has no alt text and no caption", "1.1.1");
  });

  it("a name that says nothing", () => {
    for (const alt of ["IMG_4821.jpg", "image", "DSC_0042", " ", "×"]) {
      kept("main > img", "Bread photo has no alt text", "1.1.1", (p) => (p.domSignals.images[0].alt = alt));
    }
  });

  it("a page title left as the editor wrote it", () => {
    for (const title of ["Document", "Untitled", "index", "index_2"]) {
      kept("body", "Page has no title", "N/A", (p) => (p.domSignals.pageTitle = title));
    }
  });

  it("several elements, when one of them lacks it", () => {
    kept("main > img", "Photos have no alt text", "1.1.1", (p) => (p.domSignals.images[1].alt = ""));
    kept("form > input", "Form fields have no labels", "1.3.1");
  });

  it("an element the scan did not list", () => {
    kept("main > div", "Bread photo has no alt text", "1.1.1");
    kept("main", "Bread photo has no alt text", "1.1.1");
  });

  it("a label people cannot see", () => {
    kept("form > input", "Email field has no label", "1.3.1", undefined, "The label is not visible, so sighted visitors must guess.");
    kept("form > input", "Email field has no label", "1.3.1", undefined, "The grey text inside it disappears on the first key press.");
    // Cited under 3.3.2, which the review may not claim and arrives as N/A.
    kept("form > input", "Email field has no label", "N/A");
    kept("header > button", "Menu button has no visible label");
  });

  it("the label of a group, when its first field has one", () => {
    kept("form > input", "Payment options group has no label", "1.3.1");
  });

  it("a field named by its placeholder alone", () => {
    const named = (p: Page) => (line(p, "form > textarea").text = "edit field, “Write here”");
    expect(ask("form > textarea", "Order field has no label", "1.3.1")).toBe("an element has no name or label");
    kept("form > textarea", "Order field has no label", "1.3.1", named);
  });

  it("a page title, when the description means the heading", () => {
    kept("body", "Page has no title", "1.3.1", undefined, "There is no heading at the top that says what this page is.");
  });

  it("a place on the page, and not the page", () => {
    kept("main > section", "Questions section has no headings", "1.3.1");
    kept("body", "No headings in the questions section", "1.3.1");
  });

  it("a main heading that is only the logo", () => {
    kept("body", "Page has no main heading", "1.3.1", undefined, "The only top heading is the logo.");
  });

  it("a page language, for something other than the declaration", () => {
    kept("body", "Page has no language switcher", "N/A");
    kept("main > p", "French quote has no language set", "N/A");
  });

  it("heading levels, when the walk did not read them all or axe disagrees", () => {
    kept("h2", "Headings jump a level", "1.3.1", (p) => (p.screenReaderNames.truncated = true));
    kept("h2", "Headings jump a level", "1.3.1", (p) => p.axe.violations.push({ id: "heading-order", nodes: [{ target: ["h4"], html: "" }] } as never));
  });

  it("a table's row headers, when it has headers of some kind", () => {
    kept("table", "Hours table has no row headers", "1.3.1");
  });

  it("a chart whose alt text only names it", () => {
    const chart = (p: Page) => (p.domSignals.images[0].alt = "Sales by year");
    kept("main > img", "Sales chart has no text alternative", "1.1.1", chart);
    kept("main > img", "Sales chart has no description", "1.1.1", chart);
  });

  it("a set of things of which some may be missing", () => {
    kept("table", "Hours table is missing headers", "1.3.1");
    kept("body", "Page is missing headings", "1.3.1");
    kept("body", "Page is missing landmarks", "1.3.1");
  });

  it("a carousel with no pause button that holds a video with one", () => {
    kept("video", "Carousel has no pause button", "2.2.2");
  });

  it("the keyboard, for what a control opens and for what a key does there", () => {
    kept("header > button", "Links inside the menu button can't be reached by keyboard", "N/A");
    kept("header > button", "Menu button does not work with the keyboard", "N/A");
    kept("header > button", "Round button does not show keyboard focus", "N/A");
  });

  it("focus, when the walk did not get round the page", () => {
    kept("body", "Page has no focus outline", "N/A", (p) => (p.keyboardNav.reachedEnd = false));
  });

  it("a note on the design, whatever it says", () => {
    const p = page() as unknown as MeasuredPage;
    expect(contradictionFor({ selector: "body", title: "Page has no main heading", description: "", category: "design-clarity" }, p)).toBeNull();
  });
});

describe("in the check on every AI finding", () => {
  const p = page();
  const context = {
    headingTree: [],
    landmarks: p.domSignals.landmarks,
    images: p.domSignals.images,
    interactiveElements: p.domSignals.interactiveElements,
    forms: p.domSignals.forms,
    focusOrderSample: [],
    animatedElements: [],
    automatedFindingsSummary: { coveredSelectors: [] },
  } as unknown as PageReviewContext;
  const finding = (over: Partial<AccessibilityFinding>) =>
    ({ source: "ai-review", category: "accessibility", wcagCriterion: "1.1.1", selector: "main > img", description: "It is silent.", ...over }) as AccessibilityFinding;

  it("drops the invented claim, says which, and keeps the true one", () => {
    const invented = finding({ title: "Bread photo has no alt text" });
    const fair = finding({ title: "Alt text leaves out the price on the photo" });
    const { kept, dropped } = dropUnverifiedAiFindings([invented, fair], context, pageWords(context), p as unknown as MeasuredPage);
    expect(kept).toEqual([fair]);
    expect(dropped).toEqual([{ title: "Bread photo has no alt text", why: "contradicted", claim: "an image has no alt text" }]);
  });

  it("never touches a measured finding", () => {
    const measured = finding({ source: "automated", title: "Bread photo has no alt text" });
    expect(dropUnverifiedAiFindings([measured], context, "", p as unknown as MeasuredPage).kept).toEqual([measured]);
  });
});
