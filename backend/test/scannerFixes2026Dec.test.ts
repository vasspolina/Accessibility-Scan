// The faults found by the 18 December 2026 test pass, each held by the input
// that showed it. Every one of these assertions failed before its fix.
import { describe, it, expect } from "vitest";
import { evaluateKeyboardNav, type TabStop, type FocusStyles } from "../src/services/keyboard/analyzeKeyboard.js";
import { evaluateComponents } from "../src/services/components/analyzeComponents.js";
import { evaluateMobile } from "../src/services/mobile/analyzeMobile.js";
import { evaluateScreenReaderScript } from "../src/services/screenReader/analyzeScreenReader.js";
import { parseRobotsTxt, robotsPath, discoverFromSitemap } from "../src/services/crawl/sitemap.js";
import { isPrivateOrReservedIp, assertSafeUrl } from "../src/middleware/ssrfGuard.js";
import { evaluateFormErrors, type FormErrorProbe } from "../src/services/interaction/openAndMeasure.js";
import type { DomSignals } from "../src/services/render/renderPage.js";

const ring: FocusStyles = {
  outlineStyle: "solid",
  outlineWidth: "2px",
  outlineColor: "rgb(0, 0, 0)",
  boxShadow: "none",
  backgroundColor: "rgb(255, 255, 255)",
  borderColor: "rgb(0, 0, 0)",
  backdropColor: "rgb(255, 255, 255)",
};
const tab = (selector: string, tag: string): TabStop => ({ selector, tag, focused: ring, unfocused: { ...ring, outlineStyle: "none" } });

function field(o: Partial<DomSignals["forms"][number]["fields"][number]> = {}) {
  return { selector: "input", type: "text", accessibleLabel: null, hasProgrammaticLabel: true, name: null,
    autocomplete: null, required: false, title: null, placeholder: null, visible: true, ...o };
}
function dom(o: Partial<DomSignals> = {}): DomSignals {
  return { tables: [], skipLinks: [], pageTitle: "T", headingTree: [], landmarks: [], images: [],
    interactiveElements: [], linkTexts: [], forms: [], focusOrderSample: [], animatedElements: [],
    respectsReducedMotion: false, ...o } as DomSignals;
}

describe("keyboard: tabbing through a frame is not a trap", () => {
  it("does not read three stops on one iframe as stuck focus", () => {
    const f = evaluateKeyboardNav({ mouseOnly: [], reachedEnd: true, stops: [
      tab("a:nth-of-type(1)", "a"), tab("iframe", "iframe"), tab("iframe", "iframe"), tab("iframe", "iframe"), tab("a:nth-of-type(2)", "a"),
    ] });
    expect(f.find((x) => x.ruleId === "keyboard-focus-trap")).toBeUndefined();
  });

  it("still reports focus stuck on one ordinary element", () => {
    const f = evaluateKeyboardNav({ mouseOnly: [], reachedEnd: true, stops: [
      tab("a.one", "a"), tab("div.stuck", "div"), tab("div.stuck", "div"), tab("div.stuck", "div"),
    ] });
    expect(f.find((x) => x.ruleId === "keyboard-focus-trap")).toBeDefined();
  });
});

describe("forms: only text-entry controls are personal-detail fields", () => {
  it("files no 1.3.5 or input-type note for a checkbox, a radio and a hidden input", () => {
    const f = evaluateComponents(dom({ forms: [{ selector: "form", errorMessages: [], fields: [
      field({ selector: "#news", type: "checkbox", name: "newsletter", accessibleLabel: "Email me product news" }),
      field({ selector: "#r1", type: "radio", name: "contact_by", accessibleLabel: "Phone" }),
      field({ selector: "#h", type: "hidden", name: "email_template", visible: false }),
    ] }] } as Partial<DomSignals>));
    expect(f.find((x) => x.ruleId === "component-form-autocomplete")).toBeUndefined();
    expect(f.find((x) => x.ruleId === "component-input-type")).toBeUndefined();
  });

  it("still files 1.3.5 for a text field that asks for an email address", () => {
    const f = evaluateComponents(dom({ forms: [{ selector: "form", errorMessages: [], fields: [
      field({ selector: "#e", type: "text", name: "email", accessibleLabel: "Email address" }),
    ] }] } as Partial<DomSignals>));
    expect(f.find((x) => x.ruleId === "component-form-autocomplete")).toBeDefined();
  });

  it("counts <input type=submit> as the form's submit button", () => {
    const f = evaluateComponents(dom({
      interactiveElements: [{ type: "link", selector: "a", accessibleName: "Home", href: "/", hasVisibleText: true }],
      forms: [{ selector: "form", errorMessages: [], fields: [field({ name: "msg" }), field({ name: "subject" }), field({ type: "submit" })] }],
    } as Partial<DomSignals>));
    expect(f.find((x) => x.ruleId === "component-submit-clarity")).toBeUndefined();
  });
});

describe("phone width: an unmeasured 320px is not a pass", () => {
  it("does not say the page fits at 320px when that width was never measured", () => {
    const f = evaluateMobile({
      viewportWidth: 390, documentScrollWidth: 800,
      overflowingElements: [{ selector: "table", snippet: "", overflowPx: 410 }],
      smallTapTargets: [], crowdedPairs: [], stickyCoverage: { totalPx: 0, viewportHeight: 844, elements: [] },
      reflow320: undefined,
    } as unknown as Parameters<typeof evaluateMobile>[0]);
    expect(f[0].description).not.toMatch(/It fits at the 320px width/);
    expect(f[0].description).toMatch(/could not be measured/);
  });
});

describe("links: one card for a link whose text is a web address", () => {
  it("leaves the https:// form to link-text-vague", () => {
    const sr = evaluateScreenReaderScript({ truncated: false, lines: [
      { text: "link, “https://example.com/terms”", kind: "link", selector: "p > a", issueKind: "unhelpful" },
    ] } as unknown as Parameters<typeof evaluateScreenReaderScript>[0]);
    const comp = evaluateComponents(dom({ linkTexts: [{ selector: "p > a", text: "https://example.com/terms", href: "/terms" }] } as Partial<DomSignals>));
    expect([...sr, ...comp].filter((f) => f.ruleId === "link-text-vague" || f.ruleId === "sr-vague-link-name")).toHaveLength(1);
  });
});

describe("robots.txt: rules in UTF-8 match the encoded path", () => {
  it("disallows /über-uns when the rule is written in UTF-8", () => {
    const rules = parseRobotsTxt("User-agent: *\nDisallow: /über-uns\n");
    expect(rules.isAllowed(robotsPath("https://example.de/über-uns")!)).toBe(false);
    expect(rules.isAllowed(robotsPath("https://example.de/ueber-uns")!)).toBe(true);
  });

  it("matches escapes whatever their case", () => {
    const rules = parseRobotsTxt("User-agent: *\nDisallow: /%c3%bcber\n");
    expect(rules.isAllowed(robotsPath("https://example.de/über")!)).toBe(false);
  });
});

describe("sitemap: a character reference past U+10FFFF does not throw", () => {
  it("reads the rest of the sitemap", async () => {
    const r = await discoverFromSitemap("https://example.com/", {
      fetchText: async (u: string) => (u.endsWith("robots.txt") ? null
        : "<urlset><url><loc>https://example.com/a&#1114112;b</loc></url><url><loc>https://example.com/c</loc></url></urlset>"),
    } as Parameters<typeof discoverFromSitemap>[1]);
    expect(r.urls).toContain("https://example.com/c");
  });
});

describe("address guard: reserved ranges by their bits, and IPv6 literals", () => {
  it.each(["::", "febf::1", "::ffff:7f00:1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "100.64.0.1", "127.0.0.1", "10.1.2.3", "fd00::1", "[::1]"])(
    "refuses %s",
    (ip) => expect(isPrivateOrReservedIp(ip)).toBe(true)
  );

  it.each(["93.184.216.34", "2606:4700:4700::1111", "100.128.0.1"])("lets %s through", (ip) => {
    expect(isPrivateOrReservedIp(ip)).toBe(false);
  });

  it("refuses [::1] as an address that can't be scanned, not as one that wasn't found", async () => {
    await expect(assertSafeUrl("http://[::1]/")).rejects.toThrow("This address can't be scanned.");
  });

  it("takes a public IPv6 literal without asking DNS", async () => {
    await expect(assertSafeUrl("http://[2606:4700:4700::1111]/")).resolves.toBeInstanceOf(URL);
  });
});

describe("forms: an alert() is the form speaking", () => {
  it("does not call a form silent when its submit raised a dialog", () => {
    const probe: FormErrorProbe = { form: "#f", formName: "", native: false, requestAttempted: false, requiredEmpty: 1,
      newText: [], markedInvalid: 0, linked: 0, focusMoved: false, announced: false, dialog: "Please enter your email address" } as FormErrorProbe;
    expect(evaluateFormErrors([probe]).findings.find((f) => f.ruleId === "form-error-silent")).toBeUndefined();
  });
});
