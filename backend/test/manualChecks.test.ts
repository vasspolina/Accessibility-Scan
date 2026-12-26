import { describe, it, expect } from "vitest";
import {
  buildManualChecks,
  MANUAL_CHECK_ORDER,
  TARGETS_SHOWN,
  type ManualCheckSignals,
} from "../src/services/manualChecks/buildManualChecks.js";
import { unionManualChecks, SITE_TARGETS_PER_PAGE } from "../src/services/manualChecks/siteManualChecks.js";
import { manualChecksMarkdown } from "../src/services/manualChecks/manualChecksMarkdown.js";
import { WCAG_21_AA_CRITERIA } from "../src/services/conformance/wcagCriteria.js";
import { WCAG_22_NEW_AA } from "../src/services/conformance/wcag22Readiness.js";
import { accessibilityReportSchema, type AccessibilityReport, type ManualCheck } from "../src/types/report.js";
import { toMarkdown } from "../src/cliFormats.js";
import { parseArgs } from "../src/cli.js";
import { createMcpHandler, digestReport } from "../src/mcp.js";
import { aggregateAudit } from "../src/services/crawl/aggregateAudit.js";
import type { DialogOpenerResult, DomSignals } from "../src/services/render/renderPage.js";
import type { StructureSignals } from "../src/services/structure/collectStructure.js";
import type { LanguageBlock } from "../src/services/language/collectLanguageBlocks.js";

/**
 * The checks a person makes by hand, written for the page that was scanned.
 *
 * What is tested is the tailoring, both ways. A check has to name the page's
 * own elements, or it is the generic checklist this feature replaces. And a
 * check for something the page does not have must not be written at all:
 * a captions check on a page with no video teaches the reader to skip the
 * list.
 */

type Field = DomSignals["forms"][number]["fields"][number];

function field(overrides: Partial<Field> = {}): Field {
  return {
    selector: "#name",
    type: "text",
    accessibleLabel: "Name",
    hasProgrammaticLabel: true,
    name: "name",
    autocomplete: null,
    required: false,
    title: null,
    placeholder: null,
    visible: true,
    hasAdjacentText: false,
    ...overrides,
  };
}

function dom(overrides: Partial<DomSignals> = {}): DomSignals {
  return {
    pageTitle: "Contact us",
    headingTree: [],
    landmarks: [],
    images: [],
    tables: [],
    skipLinks: [],
    interactiveElements: [],
    forms: [],
    linkTexts: [],
    focusOrderSample: [],
    animatedElements: [],
    respectsReducedMotion: true,
    mediaElements: [],
    mediaEmbeds: [],
    navigation: [],
    listeners: { motion: false, keyboardGlobal: false, gestures: false, pressWithoutRelease: [], actsOnChange: [] },
    liveRegions: 0,
    orientationLock: false,
    titleTooltips: 0,
    unmarkedScripts: 0,
    metaRefreshSeconds: null,
    overlay: { scripts: [], markers: [] } as unknown as DomSignals["overlay"],
    pageLinks: [],
    dialogs: [],
    widgets: [],
    ...overrides,
  };
}

function signals(overrides: Partial<DomSignals> = {}, rest: Partial<ManualCheckSignals> = {}): ManualCheckSignals {
  return { url: "https://shop.example/contact", dom: dom(overrides), ...rest };
}

const ids = (checks: ManualCheck[]) => checks.map((c) => c.id);
const byId = (checks: ManualCheck[], id: string) => {
  const found = checks.find((c) => c.id === id);
  if (!found) throw new Error(`no ${id} check; got ${ids(checks).join(", ")}`);
  return found;
};
const words = (c: ManualCheck) => [c.title, c.found, c.why, c.needs, ...c.steps, c.pass, c.fail].join("\n");

const contactForm = {
  selector: "form#contact",
  fields: [
    field({ selector: "#name", accessibleLabel: "Your name", required: true }),
    field({ selector: "#email", type: "email", accessibleLabel: "Email address *", required: true }),
    field({ selector: "#msg", type: "textarea", accessibleLabel: "Message" }),
    field({ selector: "#csrf", type: "hidden", accessibleLabel: null, visible: false }),
  ],
  errorMessages: [],
};

const stop = (selector: string, tag = "a") =>
  ({ selector, tag, focused: {} as never, unfocused: null }) as ManualCheckSignals["keyboard"] extends infer K
    ? K extends { stops: Array<infer S> }
      ? S
      : never
    : never;

const orderForm = {
  selector: "form#order",
  fields: [
    field({ selector: "#card", accessibleLabel: "Card number", autocomplete: "cc-number", required: true }),
    field({ selector: "#expiry", accessibleLabel: "Expiry date", autocomplete: "cc-exp", required: true }),
  ],
  errorMessages: [],
};

const passage = (text: string, o: Partial<LanguageBlock> = {}): LanguageBlock => ({
  selector: "main > p",
  text,
  words: text.split(" ").length,
  lang: "en",
  fromPage: true,
  ...o,
});
const GERMAN = "Der Kessel ist aus Stahl und er hält bei normalem Gebrauch mehr als zehn Jahre, wenn man ihn nicht in das Wasser stellt.";
const FRENCH = "La bouilloire est en acier et elle dure plus de dix ans avec un usage normal dans la cuisine.";

const structure = (o: Partial<StructureSignals> = {}): StructureSignals => ({
  typedLists: [],
  visualHeadings: [],
  typedListCount: o.typedLists?.length ?? 0,
  visualHeadingCount: o.visualHeadings?.length ?? 0,
  truncated: false,
  ...o,
});
const boldLine = { selector: "p.t", text: "Opening hours", bold: true, larger: false, sizePx: 16, bodySizePx: 16 };
const dashes = { selector: "p.l", kind: "bullets" as const, items: 3, first: "- Fill the kettle" };

const openedDialog = (o: Partial<DialogOpenerResult> = {}): DialogOpenerResult => ({
  openerSelector: "button.open-news",
  openerText: "Sign up",
  dialogSelector: "#newsletter",
  name: "Newsletter",
  brokenLabelledBy: [],
  focusMovedIn: true,
  closedByEscape: true,
  focusAfterClose: "opener",
  ...o,
});

/** A page with one of everything, for the rules every check must keep. */
function everything(): ManualCheck[] {
  return buildManualChecks(
    signals(
      {
        forms: [contactForm, orderForm, { selector: "form.search", fields: [field({ selector: "#q", type: "search", accessibleLabel: "Search" })], errorMessages: [] }],
        images: [
          { selector: "img.hero", alt: "A red kettle on a gas hob", src: "/img/kettle-red.jpg" },
          { selector: "a.logo > img", alt: "Shop Example", src: "/img/logo.svg", inLink: true },
          { selector: "img.rule", alt: "", src: "/img/divider.png" },
          { selector: "img.seal", alt: "Shop Example has sold kettles since 1962", src: "/img/seal.svg" },
          { selector: "img.shop", alt: "Shop Example has sold kettles since 1962", src: "/img/street.jpg" },
        ],
        mediaElements: [
          { selector: "video#tour", tag: "video", trackKinds: [], muted: false, hasControls: true, label: "Factory tour" },
          { selector: "audio#pod", tag: "audio", trackKinds: [], muted: false, hasControls: true, label: "" },
        ],
        mediaEmbeds: [{ selector: "iframe.yt", provider: "YouTube", title: "How to descale", src: "https://www.youtube.com/embed/x" }],
        dialogs: [
          {
            selector: "#newsletter",
            role: "dialog",
            isNativeDialog: false,
            hasAccessibleName: true,
            ariaModal: true,
            looksLikeModalOverlay: true,
            closeControl: { present: true, hasAccessibleName: true },
            hasFocusInside: false,
            visible: false,
          },
        ],
        widgets: [
          { selector: "button.open-news", kind: "dialog-trigger", label: "Sign up" },
          { selector: "button.burger", kind: "menu", label: "Menu" },
          { selector: "div.tabs", kind: "tabs", label: "Details Reviews Delivery" },
          { selector: "div.swiper", kind: "carousel", label: "Featured products" },
          { selector: "input#city", kind: "combobox", label: "City" },
          { selector: "div.price-range", kind: "slider", label: "Maximum price" },
          { selector: "button.faq-1", kind: "disclosure", label: "How long is delivery" },
        ],
        headingTree: [
          { level: 1, text: "Contact us", selector: "h1" },
          { level: 2, text: "Write to us", selector: "h2" },
        ],
        landmarks: [
          { role: "header", label: null, selector: "header" },
          { role: "main", label: null, selector: "main" },
        ],
        skipLinks: [{ selector: "a.skip", href: "#main", text: "Skip to content", targetExists: true }],
        tables: [{ selector: "table", rows: 3, cols: 3, hasHeaderCells: true, hasCaption: false, textCells: 6 }],
        interactiveElements: [
          { type: "link", selector: "a.skip", accessibleName: "Skip to content", hasVisibleText: true },
          { type: "button", selector: "button.burger", accessibleName: "Menu", hasVisibleText: true },
        ],
        listeners: { motion: false, keyboardGlobal: false, gestures: false, pressWithoutRelease: [], actsOnChange: ["select#country"] },
      },
      {
        keyboard: { stops: [stop("a.skip"), stop("a.logo"), stop("button.burger", "button")], truncated: false },
        embedCaptions: new Map([["iframe.yt", "auto-only"]]),
        dialogsProbed: 0,
        disclosuresPressed: 1,
        hoverContent: [
          { selector: "button.help", text: "Help", trigger: "hover", content: "Open every day until six", covered: "Contact us", outcome: "undecided" },
          { selector: "a.shop", text: "Shop", trigger: "hover", content: "Kettles Teapots", covered: "Contact us", outcome: "closed" },
        ],
        structure: structure({
          visualHeadings: [boldLine, { ...boldLine, selector: "p.u", text: "Our guarantee", bold: false, larger: true, sizePx: 24 }],
          typedLists: [dashes, { selector: "ul.steps", kind: "numbers-in-bullets", items: 4, first: "1. Find your receipt" }],
        }),
        languageBlocks: [GERMAN, GERMAN, GERMAN, GERMAN].map((t) => passage(t)).concat(passage(FRENCH, { selector: "#fr" })),
        captchas: [
          { selector: "div.g-recaptcha", kind: "service", service: "reCAPTCHA", name: "" },
          { selector: "img.captcha", kind: "image", service: null, name: "Captcha" },
        ],
        dialogOpeners: [openedDialog()],
      }
    )
  );
}

describe("a page with a form and an image", () => {
  const checks = buildManualChecks(
    signals({
      forms: [contactForm],
      images: [{ selector: "img.hero", alt: "A red kettle on a gas hob", src: "https://shop.example/img/kettle-red.jpg?w=800" }],
    })
  );

  it("writes the three form checks and the description review", () => {
    expect(ids(checks)).toEqual(expect.arrayContaining(["form-labels", "form-errors", "form-keyboard", "image-alt-quality"]));
  });

  it("names that page's form, by its selector and its own field labels", () => {
    for (const id of ["form-labels", "form-errors", "form-keyboard"]) {
      const check = byId(checks, id);
      expect(check.targets[0].selector).toBe("form#contact");
      expect(check.targets[0].detail).toContain("Your name");
      expect(check.targets[0].detail).toContain("Email address");
      expect(check.targetCount).toBe(1);
    }
    // The steps are about those fields, not about "a field".
    expect(byId(checks, "form-labels").steps.join(" ")).toContain('"Your name"');
    expect(byId(checks, "form-keyboard").steps.join(" ")).toContain('"Your name"');
  });

  it("gives a wrong value to type that fits the form's own fields", () => {
    expect(byId(checks, "form-errors").steps.join(" ")).toContain('Type anna@ in "Email address"');
  });

  it("counts the visible fields and leaves the hidden one out", () => {
    expect(byId(checks, "form-labels").found).toContain("1 form with 3 visible fields");
    expect(byId(checks, "form-labels").targets[0].detail).not.toContain("csrf");
    expect(byId(checks, "form-labels").steps.join(" ")).toContain("2 fields are required");
  });

  it("names that page's image, by its selector, its description and its file", () => {
    const check = byId(checks, "image-alt-quality");
    expect(check.targets).toEqual([
      { selector: "img.hero", label: '"A red kettle on a gas hob"', detail: "kettle-red.jpg" },
    ]);
    expect(check.found).toContain("1 image on this page has a description");
  });

  it("writes no check about audio or video, because the page has none", () => {
    expect(ids(checks).filter((id) => id.startsWith("media-"))).toEqual([]);
    expect(checks.map(words).join("\n")).not.toMatch(/captions|transcript|video/i);
  });

  it("writes no check about a dialog, a menu, tabs or a carousel either", () => {
    expect(ids(checks).filter((id) => id.startsWith("widget-") || id === "dialog-keyboard")).toEqual([]);
  });
});

describe("forms", () => {
  it("leaves a one-field search out of the wrong-answers check", () => {
    // There is no wrong answer to give a search box, and telling a tester
    // to look for its error message sends them after nothing.
    const checks = buildManualChecks(
      signals({ forms: [{ selector: "form.search", fields: [field({ type: "search", accessibleLabel: "Search" })], errorMessages: [] }] })
    );
    expect(ids(checks)).toContain("form-labels");
    expect(ids(checks)).toContain("form-keyboard");
    expect(ids(checks)).not.toContain("form-errors");
  });

  it("writes nothing for a form with no field a person can see", () => {
    const checks = buildManualChecks(
      signals({ forms: [{ selector: "form.track", fields: [field({ type: "hidden", visible: false })], errorMessages: [] }] })
    );
    expect(ids(checks).filter((id) => id.startsWith("form-"))).toEqual([]);
  });

  it("says what the scan's own empty submit did, where it ran", () => {
    const ran = buildManualChecks(
      signals(
        { forms: [contactForm] },
        {
          formErrors: [
            { form: "form#contact", formName: "Contact", native: false, requestAttempted: false, requiredEmpty: 2, newText: [], markedInvalid: 2, linked: 0, focusMoved: false, announced: false },
          ],
        }
      )
    );
    expect(byId(ran, "form-errors").found).toContain("sent 1 form on this page empty");
    expect(byId(ran, "form-errors").targets[0].label).toBe('the form "Contact"');
    const notRun = buildManualChecks(signals({ forms: [contactForm] }));
    expect(byId(notRun, "form-errors").found).toContain("did not send it");
  });

  it("adds the step for a list or a date only when the form has one", () => {
    const plain = byId(buildManualChecks(signals({ forms: [contactForm] })), "form-keyboard");
    expect(plain.steps.join(" ")).not.toMatch(/Down arrow|calendar/);
    const rich = byId(
      buildManualChecks(
        signals({
          forms: [
            {
              selector: "form#book",
              fields: [
                field({ selector: "#country", type: "select", accessibleLabel: "Country" }),
                field({ selector: "#day", type: "date", accessibleLabel: "Arrival" }),
              ],
              errorMessages: [],
            },
          ],
        })
      ),
      "form-keyboard"
    );
    expect(rich.steps.join(" ")).toContain('Open "Country" with the Space bar or the Down arrow');
    expect(rich.steps.join(" ")).toContain('Type the value into "Arrival"');
  });
});

describe("a form that costs money or changes an account", () => {
  const review = (fields: Field[]) => buildManualChecks(signals({ forms: [{ selector: "form", fields, errorMessages: [] }] })).find((c) => c.id === "form-review");

  it("asks for a review step on a form with card fields, and names them", () => {
    const check = byId(buildManualChecks(signals({ forms: [contactForm, orderForm] })), "form-review");
    expect(check.criteria.map((c) => c.id)).toEqual(["3.3.4"]);
    expect(check.found).toContain("1 form on this page that asks for payment details");
    expect(check.targets).toEqual([
      { selector: "form#order", label: 'the form with "Card number" and "Expiry date"', detail: "Asks for payment details: Card number and Expiry date." },
    ]);
  });

  it.each([
    ["card fields known by their words", [field({ accessibleLabel: "IBAN" })]],
    ["card fields known by their code name", [field({ accessibleLabel: null, name: "cardNumber" })]],
    ["a German card field", [field({ accessibleLabel: "Kartennummer" })]],
    ["a new password by its autocomplete value", [field({ type: "password", accessibleLabel: "Password", autocomplete: "new-password" })]],
    ["a new password by its label", [field({ type: "password", accessibleLabel: "Choose a password" })]],
    ["a password typed twice", [field({ type: "password", accessibleLabel: "Password" }), field({ type: "password", accessibleLabel: "Password again" })]],
  ])("is written for %s", (_name, fields) => {
    expect(review(fields)).toBeDefined();
  });

  it.each([
    ["a contact form", contactForm.fields],
    ["a sign-in form", [field({ type: "email", accessibleLabel: "Email" }), field({ type: "password", accessibleLabel: "Password", autocomplete: "current-password" })]],
    ["a search", [field({ type: "search", accessibleLabel: "Search the shop" })]],
    ["a gift card message", [field({ accessibleLabel: "Words for the card" })]],
    ["a customer number", [field({ accessibleLabel: "Customer number" })]],
  ])("is not written for %s", (_name, fields) => {
    expect(review(fields)).toBeUndefined();
  });
});

describe("a CAPTCHA", () => {
  it("is asked about by its service, and only where the page shows one", () => {
    const check = byId(
      buildManualChecks(signals({}, { captchas: [{ selector: "#box", kind: "service", service: "hCaptcha", name: "" }] })),
      "captcha"
    );
    expect(check.criteria.map((c) => c.id)).toEqual(["1.1.1"]);
    expect(check.targets).toEqual([{ selector: "#box", label: "the CAPTCHA (hCaptcha)" }]);
    expect(check.found).toContain("did not try to answer it");
    expect(check.steps.join(" ")).toContain("a second kind that uses a different sense");
    expect(ids(buildManualChecks(signals({}, { captchas: [] })))).not.toContain("captcha");
    expect(ids(buildManualChecks(signals()))).not.toContain("captcha");
  });

  it("names an image or a field by its own words", () => {
    const check = byId(
      buildManualChecks(
        signals({}, {
          captchas: [
            { selector: "img", kind: "image", service: null, name: "Security captcha" },
            { selector: "input", kind: "field", service: null, name: "" },
          ],
        })
      ),
      "captcha"
    );
    expect(check.targets.map((t) => t.label)).toEqual(['the CAPTCHA image "Security captcha"', "the CAPTCHA field"]);
  });
});

describe("lists and headings that are there to the eye only", () => {
  const checksOf = (o: Partial<StructureSignals>, rest: Partial<ManualCheckSignals> = {}) => buildManualChecks(signals({}, { structure: structure(o), ...rest }));

  it("asks about a bold line above a paragraph, with what was measured", () => {
    const check = byId(checksOf({ visualHeadings: [boldLine, { ...boldLine, selector: "div.b", text: "Delivery", bold: false, larger: true, sizePx: 24 }] }), "headings-visual");
    expect(check.targets).toEqual([
      { selector: "p.t", label: '"Opening hours"', detail: "Bold, above text that is not." },
      { selector: "div.b", label: '"Delivery"', detail: "24px, above text of 16px." },
    ]);
    expect(check.found).toContain("2 short lines that are bold or larger than the text under them");
    expect(check.found).not.toContain("at least");
    expect(check.criteria.map((c) => c.id)).toEqual(["1.3.1"]);
  });

  it("asks about typed lists, and says where each one starts", () => {
    const check = byId(checksOf({ typedLists: [dashes] }), "lists-typed");
    expect(check.targets).toEqual([
      {
        selector: "p.l",
        label: 'the list that starts "- Fill the kettle"',
        detail: "3 lines in a row start with a typed bullet or dash. They are in no list in the code.",
      },
    ]);
    expect(check.steps.join(" ")).toContain("as in a dialogue");
    // Numbers typed inside a real list are no dialogue.
    const inList = byId(checksOf({ typedLists: [{ ...dashes, kind: "numbers-in-bullets", first: "1. Go" }] }), "lists-typed");
    expect(inList.steps.join(" ")).not.toContain("dialogue");
  });

  it("counts them all, and says at least where the scan ran out of time", () => {
    const check = byId(checksOf({ visualHeadings: [boldLine], visualHeadingCount: 20, truncated: true }), "headings-visual");
    expect(check.targetCount).toBe(20);
    expect(check.found).toContain("at least 20 short lines");
  });

  it("writes nothing where there are none, or where the pass did not run", () => {
    for (const checks of [checksOf({}), buildManualChecks(signals())]) {
      expect(ids(checks)).not.toContain("lists-typed");
      expect(ids(checks)).not.toContain("headings-visual");
    }
  });

  it("leaves out a line the report already states a fault for", () => {
    expect(ids(checksOf({ visualHeadings: [boldLine] }, { statedFaults: new Map([["p.t", new Set(["1.3.1"])]]) }))).not.toContain("headings-visual");
  });
});

describe("the language of the words", () => {
  it("asks about a passage that does not look like the language of the page", () => {
    const checks = buildManualChecks(signals({}, { languageBlocks: [passage(FRENCH, { selector: "#fr" })] }));
    const check = byId(checks, "language-parts");
    expect(check.targets[0]).toMatchObject({ selector: "#fr", detail: "Looks French. The code says English." });
    expect(check.steps.join(" ")).toContain('lang="fr"');
    expect(check.criteria.map((c) => c.id)).toEqual(["3.1.2"]);
    expect(ids(checks)).not.toContain("page-language");
  });

  it("asks once about a page marked with the wrong language", () => {
    const checks = buildManualChecks(signals({}, { languageBlocks: [GERMAN, GERMAN, GERMAN, GERMAN].map((t) => passage(t)) }));
    const check = byId(checks, "page-language");
    expect(check.found).toContain('The code marks this page as English (lang="en")');
    expect(check.found).toContain("look German");
    expect(check.targets).toEqual([{ selector: "html", label: 'lang="en"', detail: "Most of the page's words look German." }]);
    expect(check.criteria.map((c) => c.id)).toEqual(["3.1.1"]);
    expect(ids(checks)).not.toContain("language-parts");
  });

  it("writes nothing for a page in the language it says", () => {
    const checks = buildManualChecks(signals({}, { languageBlocks: [passage(GERMAN, { lang: "de-AT" }), passage(FRENCH, { lang: "fr", fromPage: false })] }));
    expect(ids(checks).filter((id) => id.includes("language"))).toEqual([]);
  });
});

describe("audio and video", () => {
  const video = (o: Partial<DomSignals["mediaElements"][number]> = {}) => ({
    selector: "video#tour",
    tag: "video" as const,
    trackKinds: [] as string[],
    muted: false,
    hasControls: true,
    label: "Factory tour",
    ...o,
  });

  it("names the video and says whether it has a captions track", () => {
    const check = byId(buildManualChecks(signals({ mediaElements: [video()] })), "media-captions");
    expect(check.targets[0]).toEqual({ selector: "video#tour", label: 'the video "Factory tour"', detail: "Has no captions track." });
    expect(check.steps[0]).toContain('Play the video "Factory tour"');
    expect(check.criteria.map((c) => c.id)).toEqual(["1.2.2"]);
  });

  it("says nothing about a muted background video", () => {
    // Silent by construction: the same rule as the undecided rows.
    expect(ids(buildManualChecks(signals({ mediaElements: [video({ muted: true })] }))).filter((id) => id.startsWith("media-"))).toEqual([]);
  });

  it("passes on what the provider said about an embed's captions", () => {
    const check = byId(
      buildManualChecks(
        signals(
          { mediaEmbeds: [{ selector: "iframe.yt", provider: "YouTube", title: "How to descale" }] },
          { embedCaptions: new Map([["iframe.yt", "auto-only"]]) }
        )
      ),
      "media-captions"
    );
    expect(check.targets[0].detail).toContain("automatic captions only");
    expect(check.steps.join(" ")).toContain("1 video has automatic captions only");
  });

  it("asks for a transcript only where there is audio", () => {
    const withAudio = buildManualChecks(signals({ mediaElements: [video({ selector: "audio#pod", tag: "audio", label: "" })] }));
    expect(ids(withAudio)).toContain("media-transcript");
    expect(ids(withAudio)).not.toContain("media-captions");
    const spotify = buildManualChecks(signals({ mediaEmbeds: [{ selector: "iframe.sp", provider: "Spotify", title: "Episode 4" }] }));
    expect(ids(spotify)).toContain("media-transcript");
    expect(ids(spotify)).not.toContain("media-captions");
    expect(ids(buildManualChecks(signals({ mediaElements: [video()] })))).not.toContain("media-transcript");
  });
});

describe("images", () => {
  it("does not ask about an image the report already states a fault for", () => {
    const checks = buildManualChecks(
      signals(
        {
          images: [
            { selector: "img.a", alt: "IMG_2041.jpg", src: "/IMG_2041.jpg" },
            { selector: "img.b", alt: "Two people at a market stall", src: "/market.jpg" },
          ],
        },
        {
          statedFaults: new Map([
            ["img.a", new Set(["1.1.1"])],
            // Too wide for a phone, which is no answer about its description.
            ["img.b", new Set(["1.4.10"])],
          ]),
        }
      )
    );
    expect(byId(checks, "image-alt-quality").targets.map((t) => t.selector)).toEqual(["img.b"]);
  });

  it("asks once about a picture that is on the page twice", () => {
    const logo = { alt: "Shop Example", src: "/logo.svg" };
    const checks = buildManualChecks(signals({ images: [{ selector: "header img", ...logo }, { selector: "footer img", ...logo }] }));
    expect(byId(checks, "image-alt-quality").targetCount).toBe(1);
  });

  it("says what a linked image's description is for", () => {
    const checks = buildManualChecks(signals({ images: [{ selector: "a > img", alt: "Shop Example", src: "/logo.svg", inLink: true }] }));
    const check = byId(checks, "image-alt-quality");
    expect(check.targets[0].detail).toBe("logo.svg, inside a link or a button");
    expect(check.steps.join(" ")).toContain("where the link goes");
  });

  it("asks about images marked as decoration apart from the described ones", () => {
    const checks = buildManualChecks(signals({ images: [{ selector: "img.rule", alt: "", src: "/divider.png" }] }));
    expect(ids(checks)).toContain("image-decorative");
    expect(ids(checks)).not.toContain("image-alt-quality");
    expect(byId(checks, "image-decorative").targets[0]).toEqual({ selector: "img.rule", label: "divider.png", detail: undefined });
  });

  it("leaves an image with no alt attribute to the findings", () => {
    // A missing alt is axe's finding. It is not decoration and it is not a
    // description to review.
    const checks = buildManualChecks(signals({ images: [{ selector: "img.x", alt: null, src: "/x.png" }] }));
    expect(ids(checks).filter((id) => id.startsWith("image-"))).toEqual([]);
  });

  it("says where two different pictures have one description, and lists them first", () => {
    const alt = "Shop Example has sold kettles since 1962. The shop is in Leeds.";
    const checks = buildManualChecks(
      signals({
        images: [
          { selector: "img.hero", alt: "A red kettle on a gas hob", src: "/hero.jpg" },
          { selector: "img.logo", alt, src: "/logo.svg" },
          { selector: "img.street", alt, src: "/street.png" },
        ],
      })
    );
    const check = byId(checks, "image-alt-quality");
    expect(check.targets.map((t) => t.selector)).toEqual(["img.logo", "img.street", "img.hero"]);
    expect(check.targets[0].detail).toBe("logo.svg, the same description as a different picture");
    expect(check.targets[2].detail).toBe("hero.jpg");
    expect(check.found).toContain("2 different pictures have the same description");
    expect(check.steps.join(" ")).toContain("side by side");
  });

  it("says nothing of the kind about one picture served in two sizes", () => {
    const alt = "Two people at a market stall";
    const check = byId(
      buildManualChecks(signals({ images: [{ selector: "img.a", alt, src: "/market-400x300.jpg" }, { selector: "img.b", alt, src: "/market-1200x900.jpg" }] })),
      "image-alt-quality"
    );
    expect(check.targets).toEqual([{ selector: "img.a", label: `"${alt}"`, detail: "market-400x300.jpg" }]);
    expect(words(check)).not.toMatch(/same description/);
  });

  it("lists the first images and counts the rest", () => {
    const images = Array.from({ length: 20 }, (_, i) => ({ selector: `img:nth-of-type(${i + 1})`, alt: `Product ${i + 1}`, src: `/p${i}.jpg` }));
    const check = byId(buildManualChecks(signals({ images })), "image-alt-quality");
    expect(check.targets).toHaveLength(TARGETS_SHOWN);
    expect(check.targetCount).toBe(20);
  });
});

describe("dialogs and other components", () => {
  const widget = (kind: NonNullable<DomSignals["widgets"]>[number]["kind"], label = "Label") => ({ selector: `.${kind}`, kind, label });

  it.each([
    ["dialog-trigger", "dialog-keyboard"],
    ["menu", "widget-menu"],
    ["tabs", "widget-tabs"],
    ["carousel", "widget-carousel"],
    ["combobox", "widget-combobox"],
    ["slider", "widget-slider"],
    ["disclosure", "widget-disclosure"],
  ] as const)("a %s on the page gives the %s check, about that element", (kind, id) => {
    const checks = buildManualChecks(signals({ widgets: [widget(kind, "Opening hours")] }));
    const check = byId(checks, id);
    expect(check.targets[0].selector).toBe(`.${kind}`);
    expect(check.targets[0].label).toContain('"Opening hours"');
    expect(check.steps[0]).toContain('"Opening hours"');
    // And only that component's check.
    expect(ids(checks).filter((x) => x.startsWith("widget-") || x === "dialog-keyboard")).toEqual([id]);
  });

  it("asks about hover content only where something opened and the report states no fault", () => {
    const help = { selector: "button.help", text: "Help", trigger: "hover", content: "Open until six", covered: "Contact us" } as const;
    const check = byId(buildManualChecks(signals({}, { hoverContent: [{ ...help, outcome: "undecided" }] })), "hover-content");
    expect(check.found).toContain("1 control that opens");
    expect(check.found).toContain("Escape did not close it on that control");
    expect(check.steps[0]).toContain('"Help"');
    expect(ids(buildManualChecks(signals({}, { hoverContent: [{ ...help, outcome: "stays-open" }] })))).not.toContain("hover-content");
    expect(ids(buildManualChecks(signals({}, { hoverContent: [] })))).not.toContain("hover-content");
  });

  it("tests focus going in, staying in and coming back for a dialog", () => {
    const check = byId(buildManualChecks(signals({ widgets: [widget("dialog-trigger", "Sign up")] })), "dialog-keyboard");
    const steps = check.steps.join(" ");
    expect(steps).toContain("The focus should be inside the dialog");
    expect(steps).toContain("stay inside");
    expect(steps).toContain("Press Escape");
    expect(steps).toContain("the control that opened the dialog");
    expect(check.found).toContain("A dialog that opens on a click was not opened");
  });

  describe("where the scan opened dialogs itself", () => {
    const trigger = (n: number) => ({ selector: `#open-${n}`, kind: "dialog-trigger" as const, label: `Open ${n}` });
    const result = (n: number, o: Partial<DialogOpenerResult> = {}) =>
      openedDialog({ openerSelector: `#open-${n}`, openerText: `Open ${n}`, dialogSelector: `#dialog-${n}`, ...o });
    const check = (triggers: number, openers: DialogOpenerResult[] | undefined) =>
      byId(buildManualChecks(signals({ widgets: Array.from({ length: triggers }, (_, i) => trigger(i + 1)) }, { dialogOpeners: openers })), "dialog-keyboard");

    it("says how many it opened, and lists the ones it did not", () => {
      const c = check(5, [result(1), result(2), result(3)]);
      expect(c.found).toContain("The scan found 5 controls that open a dialog.");
      expect(c.found).toContain("The scan opened 3 dialogs from their buttons with the Enter key.");
      expect(c.found).toContain("Each time the focus moved into the dialog, Escape closed it, and the focus went back to the button.");
      expect(c.found).not.toContain("was not opened");
      expect(c.targets.map((t) => t.selector)).toEqual(["#open-4", "#open-5"]);
      expect(c.targetCount).toBe(2);
      expect(c.steps[0]).toContain('"Open 4"');
      // What it did not try inside the three it opened is still asked for.
      expect(c.steps.at(-1)).toContain('"Open 1"');
      expect(c.steps.at(-1)).toContain("press Tab through every control");
    });

    it("asks only for what is left where all of them opened and closed cleanly", () => {
      const c = check(2, [result(1), result(2, { name: "" })]);
      const steps = c.steps.join(" ");
      expect(c.targets).toEqual([
        { selector: "#open-1", label: 'the control "Open 1"', detail: 'Opens the dialog named "Newsletter".' },
        { selector: "#open-2", label: 'the control "Open 2"', detail: "Opens a dialog with no name." },
      ]);
      expect(steps).toContain("stay inside");
      expect(steps).toContain("its own close button");
      expect(steps).not.toContain("Escape");
      expect(c.pass).not.toContain("Escape");
    });

    it("asks for everything where one of them did not close cleanly, and says what happened", () => {
      const c = check(2, [result(1), result(2, { closedByEscape: false, closedBy: "Close", focusAfterClose: "body" })]);
      expect(c.found).toContain("The focus moved into 2 of the 2, Escape closed 1, and the focus went back to the button from 1.");
      expect(c.steps.join(" ")).toContain("Press Escape");
      const one = check(1, [result(1, { focusAfterClose: "body" })]);
      expect(one.found).toContain("The focus moved into it, Escape closed it, and the focus did not go back to the button.");
    });

    it("counts a dialog and the control that opened it as done together", () => {
      const checks = buildManualChecks(
        signals(
          {
            widgets: [trigger(1)],
            dialogs: [
              { selector: "#dialog-1", role: "dialog", isNativeDialog: true, hasAccessibleName: true, ariaModal: true, looksLikeModalOverlay: true, closeControl: null, hasFocusInside: false, visible: false },
            ],
          },
          { dialogOpeners: [result(1)] }
        )
      );
      expect(byId(checks, "dialog-keyboard").targets.map((t) => t.selector)).toEqual(["#open-1"]);
    });

    it("writes the check for a dialog that is in no code until its button is pressed", () => {
      expect(check(0, [result(1)]).found).toMatch(/^The scan opened 1 dialog from its button/);
    });

    it("words it as before where nothing was opened", () => {
      for (const openers of [undefined, []]) {
        const c = check(1, openers);
        expect(c.found).toBe("The scan found 1 control that opens a dialog. A dialog that opens on a click was not opened.");
        expect(c.why).not.toContain("does not click");
      }
    });
  });

  it("writes the dialog check for a dialog in the code that nothing visibly opens", () => {
    const checks = buildManualChecks(
      signals({
        dialogs: [
          { selector: "#basket", role: "dialog", isNativeDialog: false, hasAccessibleName: true, ariaModal: true, looksLikeModalOverlay: true, closeControl: null, hasFocusInside: false, visible: false },
        ],
      })
    );
    const check = byId(checks, "dialog-keyboard");
    expect(check.targets[0]).toMatchObject({ selector: "#basket", detail: "Closed when the page loaded." });
    expect(check.steps[0]).toContain("Use the page until a dialog opens");
  });

  it("survives signals collected before the widgets list existed", () => {
    const old = dom();
    delete old.widgets;
    expect(() => buildManualChecks({ url: "https://x.example/", dom: old })).not.toThrow();
  });
});

describe("the page as a whole", () => {
  it("writes the keyboard checks from the scan's own Tab walk", () => {
    const checks = buildManualChecks(
      signals(
        {
          skipLinks: [{ selector: "a.skip", href: "#main", text: "Skip to content", targetExists: true }],
          interactiveElements: [{ type: "link", selector: "a.skip", accessibleName: "Skip to content", hasVisibleText: true }],
        },
        { keyboard: { stops: [stop("a.skip"), stop("nav a"), stop("button", "button")], truncated: false } }
      )
    );
    const order = byId(checks, "keyboard-order");
    expect(order.found).toContain("recorded 3 stops");
    expect(order.found).toContain('"Skip to content"');
    expect(order.steps[0]).toContain("https://shop.example/contact");
    expect(order.steps[1]).toContain('the skip link "Skip to content"');
    expect(order.criteria.map((c) => c.id)).toContain("2.4.1");
    expect(order.targets[0]).toEqual({ selector: "a.skip", label: 'stop 1, "Skip to content"' });
    expect(byId(checks, "focus-visible").found).toContain("each of the 3 stops");
    const one = buildManualChecks(
      signals(
        { interactiveElements: [{ type: "link", selector: "a.more", accessibleName: "Learn more", hasVisibleText: true }] },
        { keyboard: { stops: [stop("a.more")], truncated: false } }
      )
    );
    expect(byId(one, "focus-visible").found).toContain("at the 1 stop it recorded");
  });

  it("names a stop by its field's label, and an unnamed one by what it is", () => {
    const order = byId(
      buildManualChecks(
        signals({ forms: [contactForm] }, { keyboard: { stops: [stop("#email", "input"), stop("div.x > a"), stop("button.go", "button")], truncated: false } })
      ),
      "keyboard-order"
    );
    expect(order.targets.map((t) => t.label)).toEqual(['stop 1, "Email address"', "stop 2, a link", "stop 3, a button"]);
  });

  it("says so when the walk was cut short or did not run", () => {
    const cut = byId(
      buildManualChecks(signals({}, { keyboard: { stops: [stop("a")], truncated: true } })),
      "keyboard-order"
    );
    expect(cut.found).toContain("the rest of the page was not walked");
    const failed = byId(
      buildManualChecks(
        signals({ interactiveElements: [{ type: "link", selector: "a", accessibleName: "Home", hasVisibleText: true }] }, { keyboard: { stops: [], failed: true } })
      ),
      "keyboard-order"
    );
    expect(failed.found).toContain("did not finish");
  });

  it("writes no keyboard check for a page with nothing to operate", () => {
    const checks = buildManualChecks(signals());
    expect(ids(checks)).toEqual(["zoom-reflow", "screen-reader"]);
  });

  it("tells the listener what they should hear on this page", () => {
    const check = byId(
      buildManualChecks(
        signals({
          pageTitle: "Contact us | Shop Example",
          headingTree: [
            { level: 1, text: "Contact us", selector: "h1" },
            { level: 2, text: "Opening hours", selector: "h2" },
          ],
          landmarks: [{ role: "main", label: null, selector: "main" }],
        })
      ),
      "screen-reader"
    );
    const steps = check.steps.join(" ");
    expect(steps).toContain('"Contact us | Shop Example"');
    expect(steps).toContain("2 headings");
    expect(steps).toContain('"Contact us" as the main one');
    expect(check.targets[0]).toEqual({ selector: "h1", label: 'heading level 1, "Contact us"' });
  });

  it("adds voice control and the magnifier as steps, not as checks of their own", () => {
    const menu = { type: "button", selector: "button.menu", accessibleName: "Menu", hasVisibleText: true };
    const icon = { type: "button", selector: "button.icon", accessibleName: "Search", hasVisibleText: false };
    const checks = buildManualChecks(
      signals({ interactiveElements: [icon, menu] }, { keyboard: { stops: [stop("button.icon", "button"), stop("button.menu", "button")], truncated: false } })
    );
    const listen = byId(checks, "screen-reader");
    expect(listen.title).toContain("voice control");
    expect(listen.steps.at(-1)).toContain('the words you see on "Menu"');
    expect(listen.criteria.map((c) => c.id)).toContain("2.5.3");
    const zoom = byId(checks, "zoom-reflow");
    expect(zoom.steps.at(-1)).toContain("screen magnifier");
    expect(zoom.criteria.map((c) => c.id)).toContain("2.4.7");
    expect(ids(checks).filter((id) => /voice|magnif/.test(id))).toEqual([]);
  });

  it("asks for neither on a page with nothing to operate", () => {
    const text = buildManualChecks(signals()).map(words).join(" ");
    expect(text).not.toMatch(/voice control|magnifier/i);
  });

  it("does not ask for a control the Tab walk never reached to be called by voice", () => {
    const checks = buildManualChecks(
      signals(
        {
          interactiveElements: [
            { type: "button", selector: "button.burger", accessibleName: "Menu", hasVisibleText: true },
            { type: "link", selector: "a.shop", accessibleName: "Shop", hasVisibleText: true },
          ],
        },
        { keyboard: { stops: [stop("a.shop")], truncated: false } }
      )
    );
    expect(byId(checks, "screen-reader").steps.at(-1)).toContain('"Shop"');
  });

  it("mentions a data table at 400% only when the page has one", () => {
    const none = byId(buildManualChecks(signals()), "zoom-reflow");
    expect(words(none)).not.toMatch(/table/);
    const one = byId(
      buildManualChecks(signals({ tables: [{ selector: "table", rows: 3, cols: 3, hasHeaderCells: true, hasCaption: false, textCells: 6 }] })),
      "zoom-reflow"
    );
    expect(one.found).toContain("1 data table");
  });
});

describe("what every check keeps", () => {
  const all = everything();

  it("covers every kind of check, in the order a tester makes them", () => {
    expect(ids(all)).toEqual([...MANUAL_CHECK_ORDER]);
  });

  it("cites only criteria this report knows, by their own name and level", () => {
    const known = new Map<string, { name: string; level: string }>([
      ...WCAG_21_AA_CRITERIA.map((c) => [c.id, c] as const),
      ...WCAG_22_NEW_AA.map((c) => [c.id, c] as const),
    ]);
    for (const check of all) {
      expect(check.criteria.length, `${check.id} cites nothing`).toBeGreaterThan(0);
      for (const c of check.criteria) {
        expect(known.get(c.id), `${check.id} cites unknown ${c.id}`).toBeDefined();
        expect(c.name).toBe(known.get(c.id)!.name);
        expect(c.level).toBe(known.get(c.id)!.level);
        expect(Boolean(c.newIn22)).toBe(WCAG_22_NEW_AA.some((x) => x.id === c.id));
      }
    }
  });

  it("gives steps, a pass and a fail a person can follow", () => {
    for (const check of all) {
      expect(check.steps.length, `${check.id} has too few steps`).toBeGreaterThanOrEqual(3);
      expect(check.pass.length, `${check.id} pass`).toBeGreaterThan(20);
      expect(check.fail.length, `${check.id} fail`).toBeGreaterThan(20);
      expect(check.title.split(/\s+/).length, `${check.id} title is long`).toBeLessThanOrEqual(9);
      expect(check.targets.length).toBeLessThanOrEqual(TARGETS_SHOWN);
      expect(check.targetCount).toBeGreaterThanOrEqual(check.targets.length);
    }
  });

  it("writes inside the audit-copy rules", () => {
    // docs/AUDIT-COPY.md, the mechanically decidable half, and the widget's
    // own words to avoid (no "someone", no padding).
    const BANNED =
      /\b(seamless|robust|comprehensive|holistic|cutting.edge|powerful|crucial|vital|essential|delve|leverag\w*|utili[sz]\w*|empower\w*|unlock\w*|ensure\w*|foster\w*|not just\b|isn't merely|at its core|testament to|worth noting|may potentially|could possibly|someone|simply|just\b|compliant|fully accessible)\b/i;
    for (const check of all) {
      const text = words(check);
      const hit = text.match(BANNED);
      expect(hit, `${check.id} uses "${hit?.[0]}"`).toBeNull();
      expect(text.includes("?"), `${check.id} asks a question`).toBe(false);
      expect(/[—–]/.test(text), `${check.id} uses a long dash`).toBe(false);
    }
  });

  it("is data a stored report can carry", () => {
    const report: AccessibilityReport = {
      url: "https://shop.example/contact",
      scannedAt: "2026-11-29T10:00:00.000Z",
      score: 90,
      summary: { critical: 0, serious: 0, moderate: 0, minor: 0, total: 0 },
      categorySummary: { accessibility: 0, designClarity: 0, darkPattern: 0 },
      findings: [],
      manualChecks: all,
      meta: { axeVersion: "1", renderTimeMs: 1, aiReviewTimeMs: 0, aiReviewStatus: "disabled_by_request" },
    };
    expect(accessibilityReportSchema.safeParse(report).success).toBe(true);
    // And a report from before the field existed still parses.
    const { manualChecks: _dropped, ...older } = report;
    expect(accessibilityReportSchema.safeParse(older).success).toBe(true);
  });
});

describe("text from the page", () => {
  it("is quoted, flattened and cut, never passed through whole", () => {
    const long = "Buy now\n\n   " + "very ".repeat(60) + 'cheap "kettles"';
    const check = byId(buildManualChecks(signals({ images: [{ selector: "img", alt: long, src: "/a.png" }] })), "image-alt-quality");
    const label = check.targets[0].label!;
    expect(label).not.toMatch(/\n/);
    expect(label.length).toBeLessThanOrEqual(122);
    expect(label.startsWith('"') && label.endsWith('"')).toBe(true);
    expect(label.slice(1, -1)).not.toContain('"');
  });
});

// ---- Where the checks go --------------------------------------------------

function report(url: string, manualChecks?: ManualCheck[]): AccessibilityReport {
  return {
    url,
    scannedAt: "2026-11-29T10:00:00.000Z",
    score: 80,
    summary: { critical: 0, serious: 0, moderate: 0, minor: 0, total: 0 },
    categorySummary: { accessibility: 0, designClarity: 0, darkPattern: 0 },
    findings: [],
    ...(manualChecks ? { manualChecks } : {}),
    meta: { axeVersion: "1", renderTimeMs: 1, aiReviewTimeMs: 0, aiReviewStatus: "disabled_by_request" },
  };
}

describe("the checks of a whole site", () => {
  const home = buildManualChecks({ url: "https://shop.example/", dom: dom({ images: [{ selector: "img.hero", alt: "A kettle", src: "/k.jpg" }] }) });
  const contact = buildManualChecks({
    url: "https://shop.example/contact",
    dom: dom({
      forms: [contactForm],
      images: [
        { selector: "img.a", alt: "The shop front", src: "/a.jpg" },
        { selector: "img.b", alt: "A map of the street", src: "/b.jpg" },
      ],
    }),
  });

  it("lists each kind of check once, with every page it applies to", () => {
    const site = unionManualChecks([
      { url: "https://shop.example/", manualChecks: home },
      { url: "https://shop.example/contact", manualChecks: contact },
    ])!;
    expect(site.filter((c) => c.id === "image-alt-quality")).toHaveLength(1);
    const images = site.find((c) => c.id === "image-alt-quality")!;
    expect(images.pages.map((p) => p.url)).toEqual(["https://shop.example/", "https://shop.example/contact"]);
    expect(images.pages[1].targets.map((t) => t.selector)).toEqual(["img.a", "img.b"]);
    // The form check lists only the page that has a form.
    expect(site.find((c) => c.id === "form-errors")!.pages.map((p) => p.url)).toEqual(["https://shop.example/contact"]);
    expect(site.map((c) => c.id)).toEqual([...MANUAL_CHECK_ORDER].filter((id) => site.some((c) => c.id === id)));
  });

  it("writes the steps for the page with the most to test", () => {
    const site = unionManualChecks([
      { url: "https://shop.example/", manualChecks: home },
      { url: "https://shop.example/contact", manualChecks: contact },
    ])!;
    const images = site.find((c) => c.id === "image-alt-quality")!;
    expect(images.writtenFor).toBe("https://shop.example/contact");
    expect(images.found).toContain("2 images");
    for (const p of images.pages) expect(p.targets.length).toBeLessThanOrEqual(SITE_TARGETS_PER_PAGE);
  });

  it("writes the full dialog steps where any page has a dialog the scan did not open", () => {
    const page = (url: string, triggers: number, openers?: DialogOpenerResult[]) => ({
      url,
      manualChecks: buildManualChecks({
        url,
        dom: dom({ widgets: Array.from({ length: triggers }, (_, i) => ({ selector: `#open-${i}`, kind: "dialog-trigger" as const, label: `Open ${i}` })) }),
        dialogOpeners: openers,
      }),
    });
    const opened = page("https://shop.example/", 2, [0, 1].map((i) => openedDialog({ openerSelector: `#open-${i}` })));
    const notOpened = page("https://shop.example/contact", 1);
    for (const pages of [[opened, notOpened], [notOpened, opened]]) {
      const dialog = unionManualChecks(pages)!.find((c) => c.id === "dialog-keyboard")!;
      expect(dialog.writtenFor).toBe("https://shop.example/contact");
      expect(dialog.steps.join(" ")).toContain("Press Escape");
      expect(dialog.pages).toHaveLength(2);
    }
  });

  it("is absent when no page had a check", () => {
    expect(unionManualChecks([{ url: "https://x.example/a.pdf" }])).toBeUndefined();
  });

  it("reaches the site audit", () => {
    const audit = aggregateAudit("https://shop.example/", [
      { url: "https://shop.example/", label: "Home", report: report("https://shop.example/", home) },
      { url: "https://shop.example/contact", label: "Contact", report: report("https://shop.example/contact", contact) },
      { url: "https://shop.example/gone", label: "Gone", error: "404" },
    ]);
    expect(audit.manualChecks?.find((c) => c.id === "form-labels")?.pages).toHaveLength(1);
    expect(audit.manualChecks?.some((c) => c.id.startsWith("media-"))).toBe(false);
    const none = aggregateAudit("https://shop.example/", [{ url: "https://shop.example/", label: "Home", report: report("https://shop.example/") }]);
    expect(none.manualChecks).toBeUndefined();
  });
});

describe("the checks as a document", () => {
  const checks = buildManualChecks(
    signals({ forms: [contactForm], images: [{ selector: "img.hero`|x", alt: "A `red` kettle | sale", src: "/k.jpg" }] })
  );
  const md = manualChecksMarkdown([report("https://shop.example/contact", checks)]);

  it("writes a section for the page and a numbered check under it", () => {
    expect(md).toContain("# Manual checks");
    expect(md).toContain("## https://shop.example/contact");
    expect(md).toMatch(/### 1\. Read the page at 400% zoom|### 1\. /);
    expect(md).toContain("**Steps:**");
    expect(md).toContain("**Passes when:**");
    expect(md).toContain("**Fails when:**");
    expect(md).toContain("WCAG 3.3.1 Error Identification (A)");
    expect(md).toContain("`form#contact`");
  });

  it("sets the page's own text as text, so it cannot open a code block or a table", () => {
    expect(md).toContain("`img.hero'|x`");
    expect(md).toContain("A \\`red\\` kettle \\| sale");
  });

  it("marks a criterion WCAG 2.2 added", () => {
    const withFocus = manualChecksMarkdown([
      report(
        "https://shop.example/",
        buildManualChecks(signals({}, { keyboard: { stops: [stop("a")], truncated: false } }))
      ),
    ]);
    expect(withFocus).toContain("2.4.11 Focus Not Obscured (Minimum) (AA, new in WCAG 2.2)");
  });

  it("says so for a page with none, and never claims the page is done", () => {
    const empty = manualChecksMarkdown([report("https://shop.example/a.pdf")]);
    expect(empty).toContain("No manual checks were written for this page.");
    expect(md).not.toMatch(/compliant|conforms|fully accessible/i);
  });
});

describe("the job summary, the command and the MCP tool", () => {
  const checks = buildManualChecks(signals({ forms: [contactForm] }));
  const withChecks = report("https://shop.example/contact", checks);

  it("names the checks in the Markdown summary, and only when there are some", () => {
    const md = toMarkdown([withChecks]);
    expect(md).toContain("### Checks for a person");
    expect(md).toContain("| Send each form with wrong answers | 3.3.1 A, 3.3.3 AA, 4.1.3 AA | 1 | /contact |");
    expect(toMarkdown([report("https://shop.example/")])).not.toContain("Checks for a person");
  });

  it("takes --manual-checks with a file, and refuses it without one", () => {
    const ok = parseArgs(["https://x.test", "--manual-checks", "manual.md"]);
    expect("error" in ok ? ok.error : ok.manualChecks).toBe("manual.md");
    const missing = parseArgs(["https://x.test", "--manual-checks"]);
    expect("error" in missing ? missing.error : "").toContain("--manual-checks needs a value");
  });

  it("tells the assistant which checks a person still has to make", () => {
    const text = digestReport(withChecks);
    expect(text).toContain(`${checks.length} manual checks written for this page`);
    expect(text).toContain("Send each form with wrong answers · WCAG 3.3.1 A, 3.3.3 AA, 4.1.3 AA · 1 place, first: form#contact");
    expect(text).toContain("Passes when:");
    expect(digestReport(report("https://shop.example/"))).not.toContain("manual check");
  });

  it("gives every check in full when the tool is asked for them", async () => {
    const handle = createMcpHandler({ scanPage: async () => withChecks, readSitemapPages: async () => [] });
    const call = (args: object) =>
      handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "scan_page", arguments: args } }) as Promise<any>;
    const short = (await call({ url: "https://shop.example/contact" })).result.content[0].text as string;
    const full = (await call({ url: "https://shop.example/contact", manualChecks: true })).result.content[0].text as string;
    expect(short).not.toContain("# Manual checks");
    expect(full).toContain("# Manual checks");
    expect(full).toContain("Type anna@ in");
  });
});
