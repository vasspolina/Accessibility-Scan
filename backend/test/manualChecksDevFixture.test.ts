import { it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildManualChecks, type ManualCheckSignals } from "../src/services/manualChecks/buildManualChecks.js";
import type { DomSignals } from "../src/services/render/renderPage.js";

/**
 * The widget's dev fixture carries the manual checks as the builder writes
 * them for a shop page with a form, images, a video, a dialog, a menu and
 * a carousel. This holds the fixture to the builder, so the harness never
 * shows words the server no longer writes.
 *
 * After a change to the builder's words, rewrite the fixture with
 *   REGEN_WRITE=1 npx vitest run test/manualChecksDevFixture.test.ts
 * and commit widget-business/dev-fixture.js. The site-audit copy keeps the
 * pages each check lists and takes the new words.
 */
const field = (o: Record<string, unknown>) => ({
  selector: "#x",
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
  ...o,
});
const stop = (selector: string, tag = "a") => ({ selector, tag, focused: {}, unfocused: null });

const dom = {
  pageTitle: "Example Shop: kettles and teapots",
  headingTree: [
    { level: 1, text: "Kettles made to last", selector: "main > h1" },
    { level: 2, text: "New this month", selector: "#new > h2" },
    { level: 2, text: "Write to us", selector: "#contact > h2" },
  ],
  landmarks: [
    { role: "header", label: null, selector: "header" },
    { role: "nav", label: null, selector: "nav" },
    { role: "main", label: null, selector: "main" },
    { role: "footer", label: null, selector: "footer" },
  ],
  images: [
    { selector: "header > a.logo > img", alt: "Example Shop home", src: "/img/logo.svg", inLink: true },
    { selector: "#hero > img", alt: "A red enamel kettle on a gas hob", src: "/img/kettle-red-1200.jpg" },
    { selector: "#new > ul > li:nth-of-type(1) img", alt: "Teapot", src: "/img/teapot-blue.jpg", inLink: true },
    { selector: "#new > ul > li:nth-of-type(2) img", alt: "Summer sale: 20% off all kettles until 31 August", src: "/img/banner-sale.png" },
    { selector: "#about > img", alt: "", src: "/img/divider.svg" },
    { selector: "#about > figure > img", alt: "", src: "/img/founder.jpg" },
  ],
  tables: [{ selector: "table", rows: 3, cols: 3, hasHeaderCells: true, hasCaption: false, textCells: 6 }],
  skipLinks: [{ selector: "a.skip", href: "#main", text: "Skip to content", targetExists: true }],
  interactiveElements: [
    { type: "link", selector: "a.skip", accessibleName: "Skip to content", hasVisibleText: true },
    { type: "link", selector: "header > a.logo", accessibleName: "Example Shop home", hasVisibleText: false },
    { type: "button", selector: "button.menu-toggle", accessibleName: "Menu", hasVisibleText: true },
  ],
  forms: [
    {
      selector: "form#contact-form",
      fields: [
        field({ selector: "#name", accessibleLabel: "Your name", required: true }),
        field({ selector: "#email", type: "email", accessibleLabel: "Email address", required: true }),
        field({ selector: "#country", type: "select-one", accessibleLabel: "Country" }),
        field({ selector: "#msg", type: "textarea", accessibleLabel: "Message" }),
      ],
      errorMessages: [],
    },
    { selector: "header form.search", fields: [field({ selector: "#q", type: "search", accessibleLabel: "Search the shop" })], errorMessages: [] },
  ],
  linkTexts: [],
  focusOrderSample: [],
  animatedElements: [],
  respectsReducedMotion: true,
  mediaElements: [{ selector: "#about > video", tag: "video", trackKinds: [], muted: false, hasControls: true, label: "How we make a kettle" }],
  mediaEmbeds: [{ selector: "#reviews > iframe", provider: "YouTube", title: "Descaling in two minutes", src: "https://www.youtube.com/embed/x" }],
  navigation: [],
  listeners: { motion: false, keyboardGlobal: false, gestures: false, pressWithoutRelease: [], actsOnChange: [] },
  liveRegions: 0,
  orientationLock: false,
  titleTooltips: 0,
  unmarkedScripts: 0,
  metaRefreshSeconds: null,
  overlay: { scripts: [], markers: [] },
  pageLinks: [],
  dialogs: [
    {
      selector: "#newsletter-dialog",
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
    { selector: "button.newsletter-open", kind: "dialog-trigger", label: "Get the newsletter" },
    { selector: "button.menu-toggle", kind: "menu", label: "Menu" },
    { selector: "#new > .swiper", kind: "carousel", label: "New this month" },
    { selector: "#faq > details:nth-of-type(1) > summary", kind: "disclosure", label: "How long is delivery" },
    { selector: "#faq > details:nth-of-type(2) > summary", kind: "disclosure", label: "Can I return a kettle" },
  ],
} as unknown as DomSignals;

const signals = {
  url: "https://example.com/",
  dom,
  keyboard: {
    stops: [
      stop("a.skip"),
      stop("header > a.logo"),
      stop("button.menu-toggle", "button"),
      stop("#q", "input"),
      stop("#hero a.cta"),
      ...Array.from({ length: 7 }, (_, i) => stop(`#s${i}`)),
    ],
    truncated: false,
  },
  formErrors: [{ form: "form#contact-form", formName: "Write to us" }],
  embedCaptions: new Map([["#reviews > iframe", "auto-only"]]),
  dialogsProbed: 0,
  disclosuresPressed: 2,
} as unknown as ManualCheckSignals;

const FIXTURE = path.resolve(__dirname, "../../widget-business/dev-fixture.js");
const PREFIX = "      manualChecks: ";

/** Python's json.dumps spacing, which the fixture was written with. */
function dumps(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(dumps).join(", ")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${JSON.stringify(k)}: ${dumps(v)}`)
      .join(", ")}}`;
  }
  return JSON.stringify(value);
}

it("the dev fixture's manual checks are the builder's, word for word", () => {
  const built = JSON.parse(JSON.stringify(buildManualChecks(signals)));
  const lines = fs.readFileSync(FIXTURE, "utf8").split("\n");
  const at = lines.map((l, i) => (l.startsWith(PREFIX) ? i : -1)).filter((i) => i >= 0);
  expect(at).toHaveLength(2);
  const parse = (i: number) => JSON.parse(lines[i].slice(PREFIX.length).replace(/,\s*$/, ""));
  const page = parse(at[0]);
  const site = parse(at[1]);
  const strip = ({ writtenFor: _w, pages: _p, ...check }: Record<string, unknown>) => check;
  if (process.env.REGEN_WRITE !== "1") {
    expect(page).toEqual(built);
    expect(site.map(strip)).toEqual(built);
    return;
  }
  // Only the words change: the places a check names stay as they were.
  expect(built.map((c: { id: string }) => c.id)).toEqual(page.map((c: { id: string }) => c.id));
  built.forEach((c: { targets: unknown; targetCount: number }, i: number) => {
    expect(c.targets).toEqual(page[i].targets);
    expect(c.targetCount).toBe(page[i].targetCount);
  });
  const newSite = site.map((old: { id: string; writtenFor: string; pages: unknown }) => {
    const fresh = built.find((c: { id: string }) => c.id === old.id);
    return { ...fresh, writtenFor: old.writtenFor, pages: old.pages };
  });
  lines[at[0]] = `${PREFIX}${dumps(built)},`;
  lines[at[1]] = `${PREFIX}${dumps(newSite)},`;
  fs.writeFileSync(FIXTURE, lines.join("\n"));
});
