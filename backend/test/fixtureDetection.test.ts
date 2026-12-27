import { describe, it, expect, beforeAll } from "vitest";
import path from "node:path";
import sharp from "sharp";
import { renderAndScan, captureSelectorsFresh } from "../src/services/render/renderPage.js";
import { axeToFindings } from "../src/services/merge/mergeFindings.js";
import { evaluateTypography } from "../src/services/typography/analyzeTypography.js";
import { evaluateMotion } from "../src/services/motion/analyzeMotion.js";
import { evaluateKeyboardNav } from "../src/services/keyboard/analyzeKeyboard.js";
import { evaluateComponents } from "../src/services/components/analyzeComponents.js";
import { evaluateDialogs } from "../src/services/dialog/analyzeDialogs.js";
import { evaluateForcedColors } from "../src/services/forcedColors/analyzeForcedColors.js";
import { evaluateReadingOrder } from "../src/services/readingOrder/analyzeReadingOrder.js";
import { evaluateMobile } from "../src/services/mobile/analyzeMobile.js";
import { evaluateReflowHeight } from "../src/services/reflowHeight/analyzeReflowHeight.js";
import { evaluatePixelContrast } from "../src/services/contrast/pixelContrast.js";
import { evaluateFormErrors, notePanelFindings, panelViolations } from "../src/services/interaction/openAndMeasure.js";
import { evaluateDarkPatterns } from "../src/services/darkPatterns/analyzeDarkPatterns.js";
import { evaluateTextResize } from "../src/services/textResize/analyzeTextResize.js";
import { evaluateConsentA11y } from "../src/services/consentA11y/evaluateConsentA11y.js";
import { evaluateScreenReaderScript } from "../src/services/screenReader/analyzeScreenReader.js";
import { evaluateControlContrast } from "../src/services/contrast/analyzeControlContrast.js";
import { evaluateActivation } from "../src/services/interaction/analyzeActivation.js";
import { evaluateSchemeContrast } from "../src/services/contrast/analyzeSchemeContrast.js";
import { dropBannerShadowedAriaHiddenFocus, mergeFindings } from "../src/services/merge/mergeFindings.js";
import { evaluateOverlay } from "../src/services/overlay/analyzeOverlay.js";
import type { AccessibilityFinding } from "../src/types/report.js";

// The two QA fixtures, run as a test rather than by hand.
//
// Every other test here checks a function in isolation. These check that the
// whole detection pipeline still finds a written-down list of defects in a
// page built to contain them, and still says nothing about a section built to
// be correct. That second half is the part no amount of testing against real
// sites can give you: on a real site you cannot tell a false positive from a
// finding you had not thought of.
//
// Read over file:// so this needs no network and no deployed service. The SSRF
// guard refuses localhost over HTTP and is right to; a file URL never opens a
// socket, so nothing is weakened to make this run.

/* The consent describe below also needs render-level facts (the behind-
   banner screenshot), so the last render is kept beside the findings. */
let lastRender: Awaited<ReturnType<typeof renderAndScan>> | undefined;
let lastFormErrors: ReturnType<typeof evaluateFormErrors> | undefined;

async function scanFixture(name: string): Promise<AccessibilityFinding[]> {
  const url = "file://" + path.resolve(`public/${name}`);
  const r = await renderAndScan(url, undefined, 90_000);
  lastRender = r;
  const findings = axeToFindings(r.axe);
  findings.push(...evaluateTypography(r.typographyBlocks));
  findings.push(
    ...evaluateMotion(
      r.domSignals.animatedElements,
      r.domSignals.respectsReducedMotion,
      new Set(),
      r.userPreferences
    )
  );
  findings.push(...evaluateKeyboardNav(r.keyboardNav, r.dialogKeyboard));
  findings.push(...evaluateComponents(r.domSignals));
  findings.push(...evaluateDialogs(r.domSignals.dialogs, r.dialogKeyboard, r.dialogOpeners ?? []));
  findings.push(...evaluateForcedColors(r.keyboardNav.stops, r.userPreferences));
  findings.push(...evaluateReadingOrder(r.readingOrder));
  findings.push(...evaluateMobile(r.mobileSignals));
  findings.push(...evaluateReflowHeight(r.reflowHeight));
  findings.push(...evaluatePixelContrast(r.pixelContrast));
  const opened = panelViolations(r.openedPanels);
  findings.push(...notePanelFindings(axeToFindings(opened.axe as never), opened.foundIn));
  lastFormErrors = evaluateFormErrors(r.formErrors);
  findings.push(...lastFormErrors.findings);
  findings.push(...evaluateDarkPatterns(r.darkPatternSignals));
  findings.push(...evaluateConsentA11y(r.darkPatternSignals));
  findings.push(...evaluateTextResize(r.textResizeSignals));
  findings.push(...evaluateScreenReaderScript(r.screenReaderScript));
  findings.push(...evaluateControlContrast(r.controlBoundaries));
  findings.push(...evaluateActivation(r.activation));
  return findings;
}

/* The audit-copy rules (docs/AUDIT-COPY.md), applied to every finding a
   fixture materialises — the rendered surface, not the source strings, so
   interpolated counts and joined fragments are judged as a reader sees
   them. Only the mechanically decidable half lives here; triads, sentence
   rhythm and the self-check questions stay a human's job. */
function expectAuditCopyClean(findings: AccessibilityFinding[]) {
  const BANNED =
    /\b(seamless|comprehensive|holistic|cutting.edge|powerful|crucial|vital|delve|leverag\w*|utili[sz]\w*|empower\w*|foster\w*|not just\b|isn't merely|at its core|testament to|worth noting|in today's|digital landscape|in conclusion|may potentially|could possibly|might possibly)\b/i;
  for (const f of findings) {
    for (const [part, text] of [
      ["description", f.description],
      ["fix", f.suggestedFix],
      ["title", f.title ?? ""],
    ] as const) {
      if (!text) continue;
      // Everything in the report is held to the rules, axe's help text
      // included — the reader cannot tell who wrote a sentence, so the
      // rules cannot either. (An axe upgrade that ships a banned word
      // fails here on purpose: that is a decision point, not noise.)
      if (!f.ruleId) continue;
      const hit = text.match(BANNED);
      expect(hit, `${f.ruleId} ${part} uses banned phrasing: "${hit?.[0]}"`).toBeNull();
      // Findings state; they do not ask. The criterion table's questions
      // are a different surface with a different job.
      expect(text.includes("?"), `${f.ruleId} ${part} asks a rhetorical question`).toBe(false);
      for (const para of text.split(/\n\n+/)) {
        const dashes = (para.match(/—/g) ?? []).length;
        expect(dashes <= 1, `${f.ruleId} ${part} uses ${dashes} em dashes in one paragraph`).toBe(true);
      }
    }
  }
}

describe("qa-fixture.html: the rules axe owns", () => {
  let rules: Set<string>;
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-fixture.html");
    rules = new Set(findings.map((f) => f.ruleId).filter(Boolean) as string[]);
  }, 180_000);

  it("writes its findings inside the audit-copy rules", () => {
    expectAuditCopyClean(findings);
  });


  const expected: Array<[string, string[]]> = [
    ["image with no alt", ["image-alt"]],
    ["button with no accessible name", ["button-name"]],
    ["link with no text", ["link-name"]],
    // Stable and on by default since axe-core 4.14.0. Before that it was
    // experimental and its results were filed as open questions.
    ["button whose spoken name leaves out its visible words", ["label-content-name-mismatch"]],
    ["link text that says nothing", ["link-text-vague"]],
    ["input with no label", ["label"]],
    ["text far below 4.5:1", ["color-contrast"]],
    ["heading level skipped", ["heading-order"]],
    ["list items outside a list", ["listitem", "list"]],
    ["no lang on <html>", ["html-has-lang"]],
    ["no page title", ["document-title"]],
    ["undersized targets packed together", ["mobile-tap-target"]],
  ];

  for (const [what, ids] of expected) {
    it(`finds the ${what}`, () => {
      expect(ids.some((id) => rules.has(id)), `expected one of ${ids.join(", ")}`).toBe(true);
    });
  }

  // The control section is deliberately correct. Anything flagged inside it is
  // a false positive, and this is the only way to see one.
  it("says nothing about the section built to be correct", () => {
    const controlSelectors = ["#ok-input", "main > button", "main > a", "main > img", "main > ul"];
    const offenders = findings.filter((f) =>
      controlSelectors.some((c) => (f.selector ?? "").includes(c))
    );
    expect(offenders.map((f) => `${f.ruleId} on ${f.selector}`)).toEqual([]);
  });
});

describe("qa-layers.html: the layers written for this project", () => {
  let rules: Set<string>;
  let findings: Awaited<ReturnType<typeof scanFixture>>;
  beforeAll(async () => {
    findings = await scanFixture("qa-layers.html");
    rules = new Set(findings.map((f) => f.ruleId).filter(Boolean) as string[]);
  }, 180_000);

  it("writes its findings inside the audit-copy rules", () => {
    expectAuditCopyClean(findings);
  });


  const expected = [
    "motion-infinite-no-reduced-motion",
    "typo-leading-for-measure",
    "typo-negative-letterspacing",
    "typo-font-size-small",
    "typo-allcaps-block",
    "mobile-horizontal-scroll",
    "keyboard-no-visible-focus",
    "dark-consent-asymmetry",
    "dark-preselected-optin",
    "dark-confirmshaming",
    "dark-fake-urgency",
    "component-required-cue",
    "component-submit-clarity",
    "component-skip-link",
    "keyboard-mouse-only",
    "keyboard-faint-focus",
    "control-faint-boundary",
  ];

  for (const rule of expected) {
    it(`still fires ${rule}`, () => {
      expect(rules.has(rule)).toBe(true);
    });
  }

  // Length, measured on real findings rather than on the source strings, so
  // the interpolated counts and measurements are in place exactly as a reader
  // sees them.
  //
  // The business report shows this text under "What we found" for any rule
  // with no plain-language override, and several had grown to eighty-odd
  // words by re-explaining the harm that "Why this matters" states two
  // paragraphs further down. What we found should say what we found.
  //
  // Forty-five words is about three lines at the report's measure. The cap is
  // deliberately on the same number the widget's own copy test uses, since a
  // reader cannot tell which side of the wire a paragraph came from.
  it("states each finding in about three lines", () => {
    const long = findings
      .map((f) => ({ id: f.ruleId, n: f.description.split(/\s+/).filter(Boolean).length }))
      .filter((f) => f.n > 45);
    expect(long, `over-long descriptions: ${long.map((f) => `${f.id} (${f.n}w)`).join(", ")}`).toEqual(
      []
    );
  });

  // The same for the advice, but measured per paragraph rather than per
  // string. Several fixes deliberately carry a technical half after a blank
  // line, addressed to whoever writes the code and shown only in the
  // professional view; capping the whole string would have marked that
  // structure as bloat. What is being caught here is the run-on — one
  // paragraph carrying four instructions with no line between them.
  it("keeps each paragraph of a fix to about three lines", () => {
    const long = findings
      .filter((f) => f.suggestedFix)
      .flatMap((f) =>
        f.suggestedFix!.split(/\n{2,}/).map((para) => ({
          id: f.ruleId,
          n: para.split(/\s+/).filter(Boolean).length,
        }))
      )
      .filter((f) => f.n > 45);
    expect(long, `over-long fix paragraphs: ${long.map((f) => `${f.id} (${f.n}w)`).join(", ")}`).toEqual(
      []
    );
  });

  // The browser's own focus ring is exempt from the contrast requirement —
  // 1.4.11 says so outright. The fixture leaves two elements with the default
  // ring, and on this page Chrome draws it as rgb(0, 95, 204), which against
  // the blue Accept button behind it is close to 1:1. If the exemption were
  // dropped those would be reported, so a quiet result here is load-bearing.
  it("reports the faint ring once, and never the browser's own", () => {
    const faint = findings.filter((f) => f.ruleId === "keyboard-faint-focus");
    expect(faint).toHaveLength(1);
    expect(faint[0].wcagCriterion).toBe("1.4.11");
    // Two stops carry the pale ring; the strong and default ones must not be
    // counted in with them.
    expect(faint[0].description).toContain("2 of");
  });

  // Urgency wording that names a date is a statement of fact, not a dark
  // pattern. MoMA lists closing exhibitions as "Last chance — Through Aug 9"
  // and was reported three times for manufacturing urgency about a genuine
  // published closing date. Accusing a site of a practice regulators pursue
  // is not a small thing to get wrong.
  it("does not call a dated deadline a dark pattern", () => {
    const flagged = findings
      .filter((f) => (f.ruleId ?? "").startsWith("dark-fake"))
      .map((f) => f.selector ?? "")
      .join(" ");
    expect(flagged).not.toContain("#real-deadline");
    expect(flagged).not.toContain("#dated-offer");
    // But a date says nothing about whether a stock count is real, so the
    // exemption must not reach quantity claims.
    expect(flagged).toContain("#dated-stock");
  });

  // The mouse-only check is the one most able to cry wolf: almost every
  // element on a modern page has a click handler somewhere above it, and the
  // rule is only useful if it can tell the two genuine faults in the fixture
  // apart from the five correct patterns sitting beside them.
  it("finds all five mouse-only controls and none of the correct ones", () => {
    const flagged = findings
      .filter((f) => f.ruleId === "keyboard-mouse-only")
      .map((f) => f.selector);

    // The original two, plus the two halves of the tabindex trap: a
    // focusable div whose Enter does nothing, and a tabindex="-1" div the
    // keyboard cannot reach. Both were silently excused when any [tabindex]
    // counted as keyboard-usable.
    // The fifth is an inline onclick that goes to an address no link has.
    expect(flagged).toHaveLength(5);
    expect(flagged.join(" ")).toContain("div:nth-of-type");
    // Its twin goes where a link beside it already goes: a shortcut for the
    // mouse, and nothing the keyboard is kept from.
    expect(
      findings.filter((f) => f.ruleId === "keyboard-mouse-only").map((f) => f.elementSnippet ?? "").join(" ")
    ).not.toContain("shortcut-title");
    expect(flagged.join(" ")).toContain("div");
    expect(flagged.join(" ")).toContain("span");

    // The two new findings tell the reader different things.
    const texts = findings
      .filter((f) => f.ruleId === "keyboard-mouse-only")
      .map((f) => f.description)
      .join(" ");
    expect(texts).toContain("Enter or Space there does nothing");
    expect(texts).toContain("pressing Tab never reaches it");

    // The inline-handler variant is correct and must not be among them —
    // the re-audit found the evidence check blind to on* bindings.
    expect(flagged.join(" ")).not.toContain("inline-key-button");

    // A real button, a div with role+tabindex, a wrapper around a link, a span
    // inside a link, and a full-page backdrop. Each is reachable or
    // dismissable by keyboard, so reporting any would be a false alarm. Each
    // also covers a different filter: removing any one of them from the code
    // makes this test fail, which is how they were checked.
    for (const correct of ["real-button", "real-custom-button", "click-wrapper", "card-inner", "backdrop"]) {
      expect(flagged.join(" "), `${correct} was wrongly reported`).not.toContain(correct);
    }
  });
});

// The dialog keyboard probe drives a real Escape key and real Tab presses at
// a modal that is open on arrival, so it can only be tested end to end. Two
// fixtures, because a rule that fires on every modal it sees would pass a
// test that only ever showed it a broken one.
describe("the dialog keyboard probe", () => {
  // Screenshots are attached by the scan pipeline, not by the evaluators, so
  // this checks the layer that actually captures: whether the render pass
  // could resolve the dialog's selector and photograph it.
  //
  // The regression it guards is quiet and total. An id starting with a digit
  // is legal HTML but an invalid CSS identifier — "#6a67b23825139" is a
  // syntax error, so every querySelector for it throws. Generated consent
  // markup produces such ids routinely. Both capture passes caught the error
  // and moved on, so the finding simply arrived with nothing to show.
  it("photographs a dialog whose id is not a valid CSS identifier", async () => {
    const url = "file://" + path.resolve("public/qa-dialog-trap.html");
    const r = await renderAndScan(url, undefined, 90_000);
    const selector = r.domSignals.dialogs[0]?.selector;
    expect(selector, "no dialog was detected at all").toBeTruthy();
    expect(selector).toContain("\\");
    expect(
      r.elementScreenshots[selector!],
      `no screenshot captured for ${selector}`
    ).toBeTruthy();
  }, 180_000);

  it("says nothing at all about a modal that behaves", async () => {
    const findings = await scanFixture("qa-dialog-good.html");
    const dialogFindings = findings.filter((f) => (f.ruleId ?? "").startsWith("dialog-"));
    expect(dialogFindings.map((f) => `${f.ruleId} on ${f.selector}`)).toEqual([]);
  }, 180_000);

  it("proves the trap rather than inferring it", async () => {
    const findings = await scanFixture("qa-dialog-trap.html");
    const trap = findings.find((f) => f.ruleId === "dialog-keyboard-trap");
    expect(trap).toBeDefined();
    expect(trap!.severity).toBe("critical");
    expect(trap!.wcagCriterion).toBe("2.1.2");
    // The lesser complaints about the same element stay suppressed.
    expect(findings.find((f) => f.ruleId === "dialog-focus-not-moved")).toBeUndefined();

    // The selector must be valid CSS. This dialog's id starts with a digit,
    // which is legal HTML and an invalid CSS identifier, so it has to arrive
    // escaped or nothing downstream can resolve it.
    expect(trap!.selector).toContain("\\");
  }, 180_000);

  it("does not call a banner a trap when its own decline button closes it", async () => {
    const findings = await scanFixture("qa-dialog-exit.html");
    const ids = findings.map((f) => f.ruleId);
    expect(ids).not.toContain("dialog-keyboard-trap");
    const noEscape = findings.find((f) => f.ruleId === "dialog-no-escape");
    expect(noEscape?.description).toContain("I decline");
    // The decline button sits one level above the text and "I accept".
    expect(ids).not.toContain("dark-consent-no-reject");
  }, 180_000);

  it("opens dialogs built on demand and reports what they get wrong", async () => {
    const findings = await scanFixture("qa-dialog-opener.html");
    const name = findings.find(
      (f) => f.ruleId === "dialog-missing-name" && f.selector === "#account-dialog"
    );
    expect(name?.description).toContain('"account-title"');
    expect(
      findings.find((f) => f.ruleId === "dialog-focus-lost-on-close" && f.selector === "#account-dialog")
    ).toBeDefined();
    expect(
      findings
        .filter((f) => (f.ruleId ?? "").startsWith("dialog-") && f.selector === "#signin-dialog")
        .map((f) => f.ruleId)
    ).toEqual([]);
  }, 180_000);
});

// Forced colours and reduced motion are only meaningful end to end: both are
// answered by the browser under an emulated user preference, not by anything
// readable in the source.
describe("qa-preferences.html: display preferences", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-preferences.html");
  }, 180_000);

  const ruleOn = (id: string) => findings.filter((f) => f.ruleId === id).map((f) => f.selector);

  it("finds focus rings that disappear in forced colours", () => {
    expect(ruleOn("forced-colors-focus-lost")).toHaveLength(1);
  });

  it("finds the button that is nothing but a background image", () => {
    expect(ruleOn("forced-colors-icon-lost")).toEqual(["#css-icon"]);
  });

  it("finds the animation that ignores the preference, and only that one", () => {
    const flagged = ruleOn("motion-infinite-no-reduced-motion");
    expect(flagged).toHaveLength(1);
    // .calms answers the preference and sits right beside .spins; reporting
    // it would mean the probe is reading the stylesheet rather than the page.
    expect(flagged[0]).toContain("div:nth-of-type(1)");
  });

  it("says nothing about any of the five correct patterns", () => {
    // An outline on a button and on a link, the transparent-outline idiom, a
    // real <img> icon, and a button with text. Each is a pattern that looks
    // like a failure until the rule is right.
    const flagged = findings
      .filter((f) => (f.ruleId ?? "").startsWith("forced-colors-"))
      .map((f) => f.selector ?? "")
      .join(" ");
    expect(flagged).not.toContain("#real-icon");
    expect(flagged).not.toContain("#text-button");
    // The stretched-link overlay: empty, but with no background image to
    // lose. Six of these were wrongly reported on a real site before the
    // check compared normal rendering against forced colours.
    expect(flagged).not.toContain("#stretched-link");
    // The outline controls are buttons 3 and 4 plus the link in section 1.
    expect(flagged).not.toContain("button:nth-of-type(3)");
    expect(flagged).not.toContain("button:nth-of-type(4)");
    expect(flagged).not.toContain("section:nth-of-type(1) > a");
  });
});

// Visual order versus source order. Only meaningful end to end: the fault is
// the disagreement between where a control sits and where the Tab key reaches
// it, and neither is readable from the source alone.
describe("qa-reading-order.html: visual versus source order", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-reading-order.html");
  }, 180_000);

  it("finds both reordered rows and no others", () => {
    const flagged = findings.filter((f) => f.ruleId === "reading-order-mismatch");
    expect(flagged).toHaveLength(2);
    const text = flagged.map((f) => f.description).join(" ");
    expect(text).toContain("Cancel");
    expect(text).toContain("Three");
  });

  it("names the criterion it can actually prove", () => {
    const f = findings.find((x) => x.ruleId === "reading-order-mismatch");
    expect(f!.wcagCriterion).toBe("2.4.3");
    expect(f!.wcagLevel).toBe("A");
  });

  // Five layouts an earlier geometry-first version of this check called
  // broken. Each is correct, and each pins down a constraint: gov.uk's
  // single-focusable card, moma.org's and kunsthallebern.ch's columns, and a
  // dense grid whose second item sits right of its third only because the
  // third is on the next line. Removing either constraint from the probe
  // makes this test fail, which is how they were checked.
  it("says nothing about the five correct layouts beside them", () => {
    const flagged = findings
      .filter((f) => f.ruleId === "reading-order-mismatch")
      .map((f) => f.selector ?? "")
      .join(" ");
    // Everything correct lives in section 2; both faults are in section 1.
    expect(flagged).not.toContain("section:nth-of-type(2)");
  });
});

describe("qa-consent-de.html: a consent banner in a language we do not read", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-consent-de.html");
  }, 120_000);

  // The banner offers "Alle auswählen" and no way to refuse. That is the
  // asymmetry rule, and it has to fire on a German page exactly as it does
  // on an English one — the product is sold on GDPR consent.
  it("finds the missing refusal even though nothing on the page is in English", () => {
    expect(findings.map((f) => f.ruleId)).toContain("dark-consent-no-reject");
  });

  // The regression this fixture exists for. The buttons that decide anything
  // sit on the outer container; the inner one carries consent wording and its
  // own controls but no choice. Preferring the innermost block used to throw
  // away the only element that could have been judged, and the page came back
  // clean.
  it("judges the container holding the choice, not the deepest one holding text", () => {
    expect(findings.some((f) => f.ruleId.startsWith("dark-"))).toBe(true);
  });
});

describe("qa-consent-pl.html: a banner that offers a real choice", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-consent-pl.html");
  }, 120_000);

  // The half no amount of testing against real sites gives you. Accept and
  // refuse are both there, both the same size, both the same weight. Saying
  // nothing is the correct answer, and it has to stay correct in an alphabet
  // JavaScript's \b does not handle: "Odrzuć" ends in a character \b does not
  // count as part of a word, so under ASCII boundaries the refusal vanishes,
  // the banner reads as accept-only, and a page with nothing wrong with it
  // gets reported for the commonest dark pattern there is.
  it("says nothing about a refusal spelled outside the ASCII alphabet", () => {
    expect(findings.filter((f) => f.ruleId?.startsWith("dark-"))).toEqual([]);
  });
});

describe("qa-consent-frame.html: a banner served from its own document", () => {
  // Every consent management platform in wide use -- Sourcepoint, OneTrust,
  // Didomi -- serves its banner in an iframe. Two things have to hold: the
  // banner is found there at all, and we remember it was found there. Without
  // the second, the selector is a path through the frame's document that gets
  // resolved against the host page, where it means something else entirely.
  it("finds the banner in the frame and records where it was found", async () => {
    const url = "file://" + path.resolve("public/qa-consent-frame.html");
    const r = await renderAndScan(url, undefined, 90_000);
    const banner = r.darkPatternSignals.consentBanner;
    expect(banner).not.toBeNull();
    expect(banner?.frameUrl).toContain("qa-consent-frame-inner.html");
    expect(evaluateDarkPatterns(r.darkPatternSignals).map((f) => f.ruleId)).toContain(
      "dark-consent-no-reject"
    );
  }, 120_000);

  // The decoy divs in the host page match the same path the frame produced.
  // If the banner is ever reported without its frame recorded, that path will
  // quietly resolve to one of these.
  it("does not mistake the host page's own markup for the banner", async () => {
    const url = "file://" + path.resolve("public/qa-consent-frame.html");
    const r = await renderAndScan(url, undefined, 90_000);
    expect(r.darkPatternSignals.consentBanner?.snippet ?? "").not.toContain(
      "Nothing to do with consent"
    );
  }, 120_000);
});

describe("qa-shadow-keyboard.html: controls inside a shadow root", () => {
  // document.activeElement stops at a shadow host, so a walk that reads it
  // sees the same element on every Tab press. This project's own widget
  // renders into a shadow root and the scan reported a critical keyboard trap
  // and "1 of 1 stops show no focus outline" — both false, on a component that
  // traps nothing and rings every control. Every site built from web
  // components would have received the same two findings.
  it("walks into the shadow root instead of stopping at its host", async () => {
    const url = "file://" + path.resolve("public/qa-shadow-keyboard.html");
    const r = await renderAndScan(url, undefined, 90_000);
    // Five controls live in the shadow root, plus the link after it.
    expect(r.keyboardNav.stops.length).toBeGreaterThan(3);
    const hosts = r.keyboardNav.stops.filter((s) => /my-panel/i.test(s.selector ?? ""));
    expect(hosts.length, "every stop reported as the host element").toBeLessThan(
      r.keyboardNav.stops.length
    );
  }, 120_000);

  it("accuses a well-behaved component of nothing", async () => {
    const findings = await scanFixture("qa-shadow-keyboard.html");
    const ids = findings.map((f) => f.ruleId);
    expect(ids).not.toContain("keyboard-focus-trap");
    expect(ids).not.toContain("keyboard-no-visible-focus");
  }, 120_000);
});

describe("qa-shadow-pictures.html: look-alike pictures inside a component", () => {
  // The path from the shadow root also matched one picture in the page itself,
  // so both findings named that picture and showed it.
  it("names and photographs each picture, and never the page's own", async () => {
    const url = "file://" + path.resolve("public/qa-shadow-pictures.html");
    const r = await renderAndScan(url, undefined, 90_000);
    const named = (r.keyboardNav.mouseOnly ?? []).map((c) => c.selector);
    expect(named).toHaveLength(2);
    expect(new Set(named).size).toBe(2);
    for (const selector of named) expect(selector).toMatch(/my-wall/);

    const { shots } = await captureSelectorsFresh(url, named, () => true);
    const average = await Promise.all(
      named.map(async (s) => (await sharp(Buffer.from(shots[s], "base64")).stats()).channels.map((c) => c.mean))
    );
    // The first tile is red to yellow, the second blue to cyan, the page's grey.
    expect(average[0][0]).toBeGreaterThan(average[0][2] + 30);
    expect(average[1][2]).toBeGreaterThan(average[1][0] + 30);
  }, 120_000);

  it("photographs what loads only once it is scrolled to", async () => {
    const url = "file://" + path.resolve("public/qa-shadow-pictures.html");
    const { shots, unpicturable } = await captureSelectorsFresh(url, ["#late-picture"], () => true);
    expect(shots["#late-picture"], unpicturable["#late-picture"]).toBeTruthy();
  }, 60_000);
});

describe("qa-shadow-violations.html: an axe violation inside a shadow root", () => {
  // axe reports a shadow element with a nested-array target: [host, inner].
  // Joining the outer array with a space coerced that inner array with a
  // comma, and a comma makes a CSS selector LIST — "the host, or the inner
  // element". The capture photographed the component's host, the report
  // displayed a garbled selector, and dedup keyed on the wrong string.
  it("writes a piercing selector, not a selector list", async () => {
    const findings = await scanFixture("qa-shadow-violations.html");
    const alt = findings.find((f) => f.ruleId === "image-alt");
    expect(alt, "axe did not pierce the shadow root").toBeDefined();
    expect(alt!.selector).not.toContain(",");
    expect(alt!.selector).toMatch(/my-gallery/);
    expect(alt!.selector).toMatch(/img/);
  }, 120_000);

  // Playwright's CSS engine pierces open shadow roots with plain descendant
  // selectors, so the flattened path must actually photograph the image.
  it("can photograph the element the selector names", async () => {
    const findings = await scanFixture("qa-shadow-violations.html");
    const alt = findings.find((f) => f.ruleId === "image-alt");
    const url = "file://" + path.resolve("public/qa-shadow-violations.html");
    const result = await captureSelectorsFresh(url, [alt!.selector], () => true);
    expect(
      result.shots[alt!.selector],
      `no shot; reason: ${result.unpicturable[alt!.selector] ?? "none recorded"}`
    ).toBeTruthy();
  }, 120_000);
});

describe("qa-consent-frame.html: axe inside the consent frame", () => {
  // axe injected into the host page never sees inside an iframe, and on a
  // large share of European sites the iframe is where the consent controls
  // live. The frame audit runs axe in the one frame already identified as
  // holding the banner — never the whole frame tree, which would flood the
  // report with third-party ad noise.
  it("finds a violation the host-page audit cannot see", async () => {
    const url = "file://" + path.resolve("public/qa-consent-frame.html");
    const r = await renderAndScan(url, undefined, 90_000);
    const findings = axeToFindings(r.axe);
    const alt = findings.find(
      (f) => f.ruleId === "image-alt" && r.frameSelectors[f.selector]
    );
    expect(alt, "no image-alt finding attributed to the frame").toBeDefined();
  }, 120_000);

  // The host page must not be audited twice: every file:// document has the
  // literal origin "null", and an origin-matched frame lookup used to be one
  // main-frame collision away from exactly that.
  it("does not duplicate the host page's own findings", async () => {
    const url = "file://" + path.resolve("public/qa-consent-frame.html");
    const r = await renderAndScan(url, undefined, 90_000);
    const ids = r.axe.violations.map((v) => v.id);
    expect(new Set(ids).size, "a rule appears twice — host audited twice").toBe(ids.length);
  }, 120_000);
});

describe("qa-mobile.html: phone-width faults, one of each", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-mobile.html");
  }, 120_000);

  // The conformance claim is made at 320 CSS px — the width 1.4.10 is
  // defined at. It was measured at 390 only, which is the right idea asked
  // at the wrong width.
  it("measures reflow at the width the criterion defines", () => {
    const f = findings.find((x) => x.ruleId === "mobile-horizontal-scroll");
    expect(f).toBeDefined();
    expect(f!.wcagCriterion).toBe("1.4.10");
    expect(f!.description).toContain("320px");
  });

  it("flags pinned chrome holding over a third of the screen", () => {
    const f = findings.find((x) => x.ruleId === "mobile-sticky-coverage");
    expect(f).toBeDefined();
    // Advisory framing: a 2.2 readiness note, never a scored 2.1 claim.
    expect(f!.category).toBe("design-clarity");
  });

  // Both buttons pass every size rule at 44px. The fault is the 4px between
  // them: a thumb aiming for Save has no room to miss Delete.
  it("flags adequately-sized targets packed too close", () => {
    const f = findings.find((x) => x.ruleId === "mobile-target-spacing");
    expect(f).toBeDefined();
    expect(f!.description).toMatch(/\d+px apart/);
  });
});

describe("qa-mobile-good.html: phone-width done right", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-mobile-good.html");
  }, 120_000);

  // The half no real site can give you: a wide data table behind the SC's
  // own scroll-container exception, a slim pinned bar, spaced targets —
  // and the checker saying nothing about any of it.
  it("stays silent about every correct pattern", () => {
    const mobile = findings.filter((f) => f.ruleId?.startsWith("mobile-"));
    expect(mobile.map((f) => f.ruleId)).toEqual([]);
  });
});

// Text cut off at 320px on a page that does not scroll sideways. The page
// hides its sideways overflow, so the page-scroll measurement sees nothing;
// the clipped text has to be measured on the words themselves. The good
// sibling keeps the hidden overflow and every pattern that clips on purpose
// (a screen-reader-only span, an ellipsis, a closed drawer, a scrolling
// table, a peeking carousel) and must draw nothing.
describe("qa-reflow-clip.html: text cut off with no sideways scroll", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-reflow-clip.html");
  }, 120_000);

  it("finds the long heading cut off at the window's edge", () => {
    const f = findings.find((x) => x.ruleId === "reflow-clipped-text" && x.description.includes("Toegankelijkheidsverklaring"));
    expect(f).toBeDefined();
    expect(f!.wcagCriterion).toBe("1.4.10");
    expect(f!.description).toContain("320px");
  });

  it("finds the label cut off by its own box", () => {
    expect(findings.some((x) => x.ruleId === "reflow-clipped-text" && x.description.includes("Feedback en contactgegevens"))).toBe(true);
  });

  it("does not also say the page scrolls sideways", () => {
    expect(findings.some((x) => x.ruleId === "mobile-horizontal-scroll" && x.wcagCriterion === "1.4.10")).toBe(false);
  });

  it("writes its findings inside the audit-copy rules", () => {
    expectAuditCopyClean(findings);
  });
});

describe("qa-reflow-clip-good.html: nothing cut off at 320px", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-reflow-clip-good.html");
  }, 120_000);

  it("stays silent about every pattern that clips on purpose", () => {
    expect(findings.filter((f) => f.ruleId === "reflow-clipped-text").map((f) => f.description)).toEqual([]);
  });
});

// The vertical half of 1.4.10: a window 256px tall. One fixture holds a
// pinned cookie panel whose buttons fall below the edge and two bars that
// leave 16px to read through; the other holds the same parts built right (a
// panel that scrolls inside itself, a bar that stops pinning when the window
// is short, a slim header) and must draw nothing.
// Things that open and forms that refuse. Nothing wrong is visible while the
// page is as it loads: the faults are inside a closed panel and an unselected
// tab, and in what two forms do with an empty submit. The forms are tested
// with the network blocked, so the fixture's action URLs are never asked for.
describe("qa-open-forms.html: open before measuring, submit with nothing sent", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-open-forms.html");
  }, 120_000);

  it("finds the image without alt inside the closed panel, and says which control opens it", () => {
    const f = findings.find((x) => x.ruleId === "image-alt");
    expect(f).toBeDefined();
    expect(f!.description).toContain("Opening times");
  });

  it("finds the nameless button inside the unselected tab", () => {
    const f = findings.find((x) => x.ruleId === "button-name");
    expect(f).toBeDefined();
    expect(f!.description).toContain("Prices");
  });

  it("scores the form that refuses an empty submit in silence", () => {
    const f = findings.filter((x) => x.ruleId === "form-error-silent");
    expect(f.map((x) => x.selector)).toEqual(["#silent"]);
  });

  it("asks about the form whose error is neither linked nor announced", () => {
    const rows = Object.fromEntries((lastFormErrors?.undecided ?? []).map((r) => [r.ruleId, r.count]));
    expect(rows).toEqual({ "form-error-unlinked": 1, "form-error-unannounced": 1 });
  });

  it("puts the page back as it loaded", () => {
    expect(lastRender!.finalUrl).toMatch(/qa-open-forms\.html$/);
  });
});

describe("qa-open-forms-good.html: open before measuring, done right", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-open-forms-good.html");
  }, 120_000);

  it("stays silent about the panel and the three forms", () => {
    expect(findings.filter((f) => f.ruleId === "image-alt" || f.ruleId?.startsWith("form-error"))).toEqual([]);
    expect(lastRender!.formErrors?.find((p) => p.form === "#alerted")?.dialog).toBe("Enter your phone number.");
    expect(lastFormErrors?.undecided).toEqual([]);
  });
});

// Text on gradients, which axe leaves undecided. Measured from the pixels
// behind the letters: one run fails everywhere and is scored, one passes
// everywhere and is settled, one sits half on white and half on black and
// stays a question for a person.
describe("qa-contrast-images.html: text over gradients, measured from pixels", () => {
  let findings: AccessibilityFinding[];
  let undecided: string[] = [];
  beforeAll(async () => {
    findings = await scanFixture("qa-contrast-images.html");
    undecided = (lastRender!.axe.incomplete.find((r) => r.id === "color-contrast")?.nodes ?? []).map((n) => n.target.flat().join(" "));
  }, 120_000);

  it("scores the pale text that fails over all of its background", () => {
    const f = findings.filter((x) => x.ruleId === "contrast-over-image");
    expect(f.map((x) => x.selector)).toEqual(["#faint"]);
  });

  it("settles both clear cases and leaves only the split one undecided", () => {
    expect(undecided).not.toContain("#faint");
    expect(undecided).not.toContain("#dark-ok");
    expect(undecided).toContain("#half");
  });
});

describe("qa-reflow-height.html: a window 256px tall", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-reflow-height.html");
  }, 120_000);

  it("names the buttons a pinned panel leaves below the edge", () => {
    const f = findings.find((x) => x.ruleId === "reflow-height-unreachable");
    expect(f).toBeDefined();
    expect(f!.selector).toBe("#consent");
    expect(f!.description).toContain("Accept all");
    expect(f!.description).toContain("Reject all");
  });

  it("scores bars that leave less than a line", () => {
    const f = findings.find((x) => x.ruleId === "reflow-height-pinned");
    expect(f).toBeDefined();
    expect(f!.wcagCriterion).toBe("1.4.10");
  });
});

describe("qa-reflow-height-good.html: a window 256px tall, done right", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-reflow-height-good.html");
  }, 120_000);

  it("stays silent about every correct pattern", () => {
    expect(findings.filter((f) => f.ruleId?.startsWith("reflow-height")).map((f) => f.ruleId)).toEqual([]);
  });
});

// The detectors, auf Deutsch: every text heuristic outside the consent
// banner was English-only on a product built for EU sites — the coverage
// audit's sharpest product mismatch. This fixture proves the scored
// vague-link check and three dark-pattern detectors fire on German and
// French wording, and that a DATED German deadline stays unflagged: the
// MoMA false positive must not recur in translation.
describe("i18n-fixture.html: the detectors speak the market's languages", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("i18n-fixture.html");
  }, 120_000);

  it("flags the bare 'Mehr erfahren' link", () => {
    const vague = findings.filter((f) => f.ruleId === "link-text-vague");
    expect(vague.length).toBeGreaterThan(0);
  });

  it("catches the German confirmshaming decline", () => {
    expect(findings.some((f) => f.ruleId === "dark-confirmshaming")).toBe(true);
  });

  it("catches the pre-ticked German marketing checkbox", () => {
    expect(findings.some((f) => f.ruleId === "dark-preselected-optin")).toBe(true);
  });

  it("flags undated urgency and the French scarcity claim, and spares the dated deadline", () => {
    const urgency = findings.filter(
      (f) => f.ruleId === "dark-fake-urgency" || f.ruleId === "dark-fake-scarcity"
    );
    const text = urgency.map((f) => `${f.description} ${f.elementSnippet ?? ""}`).join(" | ");
    expect(urgency.length).toBeGreaterThan(0);
    expect(text).not.toMatch(/9\.\s*August/);
  });
});

// The booking.com shape, end to end: the whole page aria-hidden behind a
// consent banner that never takes focus. This exercises the entire chain the
// unit tests fake — the in-page collector measuring the banner, the render
// pass's Tab probe walking into hidden links, the evaluator's verdict, and
// the merge folding axe's per-element aria-hidden-focus echoes into the one
// finding that names the cause.
describe("consent-blocks-fixture.html: the banner that blocks the reader", () => {
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("consent-blocks-fixture.html");
  }, 120_000);

  it("flags the banner, at the top severity, on the Level A contract", () => {
    const hits = findings.filter((f) => f.ruleId === "consent-blocks-reader");
    expect(hits).toHaveLength(1);
    expect(hits[0].severity).toBe("critical");
    expect(hits[0].wcagLevel).toBe("A");
    expect(hits[0].category).toBe("accessibility");
  });

  it("captures the page behind the banner as a second screenshot", () => {
    // The hide-and-capture pass: present, non-trivial, and distinct in size
    // from the with-banner shot (the banner occupies real pixels).
    const behind = lastRender?.screenshotBehindConsentBase64;
    expect(behind, "behind-consent screenshot missing").toBeTruthy();
    expect(behind!.length).toBeGreaterThan(1000);
    expect(behind).not.toEqual(lastRender!.screenshotBase64);
  });

  it("detects the verbose pay-or-consent wall the old 2000-char cap skipped", async () => {
    // The corriere.it shape: a fixed wall whose consent prose runs past
    // 2000 characters. Production captured that wall in the screenshot
    // while detecting no banner at all — the overlay allowance is what
    // makes this fixture produce consent checks instead of silence.
    const findings = await scanFixture("consent-verbose-fixture.html");
    const consent = findings.filter((f) => (f.ruleId ?? "").includes("consent"));
    expect(consent.length).toBeGreaterThan(0);
    expect(lastRender?.darkPatternSignals.consentBanner).toBeTruthy();
    expect(lastRender?.screenshotBehindConsentBase64).toBeTruthy();

    // The behind-banner shot must actually shed the wall's DIM, not only
    // its card: the fixture wraps the card in a half-black fixed scrim —
    // the exact shape whose dim survived on corriere. With the scrim gone
    // the white page must read bright: mean luminance well above the
    // half-black composite, and brighter than the with-banner shot.
    const sharp = (await import("sharp")).default;
    const lum = async (b64: string) => {
      const stats = await sharp(Buffer.from(b64, "base64")).stats();
      return (stats.channels[0].mean + stats.channels[1].mean + stats.channels[2].mean) / 3;
    };
    const behind = await lum(lastRender!.screenshotBehindConsentBase64!);
    const withBanner = await lum(lastRender!.screenshotBase64);
    expect(behind).toBeGreaterThan(160);
    expect(behind).toBeGreaterThan(withBanner + 20);
  }, 120_000);

  it("folds axe's per-element echoes into the one card that names the cause", () => {
    // axe fires aria-hidden-focus on the hidden links; the banner finding
    // owns the fault and the echoes go.
    //
    // The dedup is asserted at the seam the pipeline actually uses. This
    // test used to route through mergeFindings — which happened to work
    // here because this harness hands the consent finding in as input, an
    // arrangement production never had: there, consent-blocks-reader was
    // pushed AFTER mergeFindings ran, its guard never saw it, and the dedup
    // was dead code while this test stayed green. A test of behaviour the
    // product does not have is worse than no test.
    expect(findings.some((f) => f.ruleId === "aria-hidden-focus")).toBe(true);
    const deduped = dropBannerShadowedAriaHiddenFocus(findings);
    expect(deduped.some((f) => f.ruleId === "consent-blocks-reader")).toBe(true);
    expect(deduped.some((f) => f.ruleId === "aria-hidden-focus")).toBe(false);
  });
});

describe("qa-sr-names.html: names that exist and help nobody", () => {
  let findings: Awaited<ReturnType<typeof scanFixture>>;
  beforeAll(async () => {
    findings = await scanFixture("qa-sr-names.html");
  }, 180_000);

  it("writes its findings inside the audit-copy rules", () => {
    expectAuditCopyClean(findings);
  });


  it("cards the filename alts and the punctuation button", () => {
    const by = new Map(findings.filter((f) => f.ruleId?.startsWith("sr-")).map((f) => [f.ruleId, f]));
    expect(by.get("sr-filename-alt")?.wcagCriterion).toBe("1.1.1");
    expect(by.get("sr-filename-alt")?.description).toContain("2 images");
    // "×" is a symbol, not a name: 4.1.2, Level A.
    expect(by.get("sr-symbol-button-name")?.wcagCriterion).toBe("4.1.2");
  });

  it("one vague link, one card — the phrase cases belong to link-text-vague", () => {
    // The re-audit's double-carding finding, pinned. "Click here", "read
    // more" and the link that reads as a raw https:// address all card
    // per link under the component pass; the screen-reader pass scores only
    // what nothing else owns (punctuation names, "www." addresses). The
    // address link used to be carded by both, as two cards.
    const phraseCards = findings.filter((f) => f.ruleId === "link-text-vague");
    expect(phraseCards.length).toBeGreaterThanOrEqual(3);
    expect(phraseCards.some((c) => (c.elementSnippet ?? "").includes("https://example.com/policy"))).toBe(true);
    expect(findings.find((f) => f.ruleId === "sr-vague-link-name")).toBeUndefined();
  });

  it("stays silent about the correct image, link and button", () => {
    const text = findings
      .filter((f) => f.ruleId?.startsWith("sr-"))
      .map((f) => f.description)
      .join(" ");
    expect(text).not.toContain("red kite");
    expect(text).not.toContain("View pricing");
    expect(text).not.toContain("Close the panel");
  });

  it("axe's own missing-name rules did not fire — these names all exist", () => {
    // The point of the whole feature: every planted fault passes axe.
    const axeNameRules = findings.filter((f) =>
      ["image-alt", "link-name", "button-name"].includes(f.ruleId ?? "")
    );
    expect(axeNameRules).toEqual([]);
  });
});

describe("qa-focus-order.html: the comparisons the walk now makes", () => {
  let findings: Awaited<ReturnType<typeof scanFixture>>;
  beforeAll(async () => {
    findings = await scanFixture("qa-focus-order.html");
  }, 180_000);

  it("writes its findings inside the audit-copy rules", () => {
    expectAuditCopyClean(findings);
  });


  it("cards the positive tabindex as the cause, with the jumps as evidence", () => {
    const f = findings.find((x) => x.ruleId === "keyboard-positive-tabindex")!;
    expect(f).toBeTruthy();
    expect(f.wcagCriterion).toBe("2.4.3");
    // Cause outranks symptom: no separate inversions card.
    expect(findings.find((x) => x.ruleId === "keyboard-focus-order")).toBeUndefined();
  });

  it("cards the link buried under the pinned curtain as 2.4.11", () => {
    const f = findings.find((x) => x.ruleId === "keyboard-focus-obscured")!;
    expect(f).toBeTruthy();
    expect(f.wcagCriterion).toBe("2.4.11");
    expect(f.description).toContain("curtain");
  });
});

describe("qa-activation.html: pressing the controls the page claims are disclosures", () => {
  let findings: Awaited<ReturnType<typeof scanFixture>>;
  beforeAll(async () => {
    findings = await scanFixture("qa-activation.html");
  }, 180_000);

  it("writes its findings inside the audit-copy rules", () => {
    expectAuditCopyClean(findings);
  });


  it("cards the button whose panel opens while aria-expanded stays false", () => {
    const f = findings.find(
      (x) => x.ruleId === "activation-stale-state" && x.description.includes("aria-expanded")
    )!;
    expect(f).toBeTruthy();
    expect(f.wcagCriterion).toBe("4.1.2");
    expect(f.selector).toContain("broken");
  });

  it("cards the lying switch and the lying toggle as their own states", () => {
    // The toggle family, which the pass could not reach before it learned
    // that a switch IS its own panel. One card per state family, each
    // naming the attribute a developer must go and update.
    const stale = findings.filter((x) => x.ruleId === "activation-stale-state");
    const text = stale.map((f) => f.description).join(" ");
    expect(text).toContain("aria-checked");
    expect(text).toContain("aria-pressed");
    for (const f of stale) expect(f.wcagCriterion).toBe("4.1.2");
  });

  it("stays silent about every correctly built control", () => {
    // Three cards: one per lying state family (expanded, checked, pressed).
    // The Space-answering switch, the Enter-answering toggle, the working
    // disclosure, the native details and the disabled switch are all correct.
    const stale = findings.filter((x) => x.ruleId === "activation-stale-state");
    expect(stale).toHaveLength(3);
    const sels = stale.map((f) => f.selector).join(" ");
    for (const good of ["good-switch", "good-toggle", "off-switch"]) {
      expect(sels, `${good} was carded`).not.toContain(good);
    }
    // And the Space-only switch really was exercised, not skipped.
    const r = lastRender!.activation?.results.find((x) => x.selector.includes("good-switch"));
    expect(r, "the Space-answering switch was never activated").toBeTruthy();
    expect(r!.before).not.toBe(r!.after);
    expect(r!.restored).toBe(true);
  });

  it("does not blame an inert button for a ticker's churn", () => {
    // The re-audit's finding: page-global DOM deltas manufactured causality.
    // The fixture's #inert button does nothing on Enter while a 100ms ticker
    // mutates the page; judged on its own aria-controls panel it is silent.
    const stale = findings.filter((x) => x.ruleId === "activation-stale-state");
    expect(stale.some((f) => f.selector.includes("inert"))).toBe(false);
    const r = lastRender!.activation?.results.find((x) => x.selector.includes("inert"));
    expect(r, "the inert button was activated and measured").toBeTruthy();
    expect(r!.domChanged).toBe(false);
  });

  it("left every panel the way it found it", () => {
    expect(lastRender!.activation?.results.every((r) => r.restored)).toBe(true);
  });
});

describe("qa-scheme-contrast.html: contrast in the states one axe run never sees", () => {
  let findings: Awaited<ReturnType<typeof scanFixture>>;
  beforeAll(async () => {
    findings = await scanFixture("qa-scheme-contrast.html");
    findings.push(
      ...evaluateSchemeContrast({
        light: lastRender!.axe,
        dark: lastRender!.darkContrast,
        mobile: lastRender!.mobileContrast,
      })
    );
  }, 180_000);

  it("writes its findings inside the audit-copy rules", () => {
    expectAuditCopyClean(findings);
  });


  it("cards the dark theme's muted text, which the light run passes", () => {
    const f = findings.find((x) => x.ruleId === "color-contrast-dark")!;
    expect(f).toBeTruthy();
    expect(f.wcagCriterion).toBe("1.4.3");
    expect(findings.filter((x) => x.ruleId === "color-contrast").length).toBe(0);
  });

  it("cards the phone-only banner the desktop layout never shows", () => {
    const f = findings.find((x) => x.ruleId === "color-contrast-mobile")!;
    expect(f).toBeTruthy();
    expect(f.description).toContain("phone width");
  });
});

// The overlay note is not a finding, so it is read from the render's signals
// and the evaluator, not from the findings list scanFixture returns.
describe("qa-overlay.html: an accessibility overlay on the page", () => {
  let signals: NonNullable<typeof lastRender>["domSignals"]["overlay"];
  let findings: AccessibilityFinding[];
  beforeAll(async () => {
    findings = await scanFixture("qa-overlay.html");
    signals = lastRender!.domSignals.overlay;
  }, 180_000);

  it("reads the page's script addresses, without the query string or fragment", () => {
    const stub = signals.scriptSrcs.filter((s) => s.includes("qa-overlay-stub"));
    expect(stub).toHaveLength(1);
    expect(stub[0].startsWith("file://")).toBe(true);
    expect(stub[0].endsWith("/public/qa-overlay-stub.js")).toBe(true);
    // The account key in the fixture's query string never leaves the page.
    expect(JSON.stringify(signals)).not.toContain("QA-TEST-0001");
  });

  it("names the one vendor whose widget element the script built", () => {
    // No script address: the stub is a local file, and a file: address
    // belongs to nobody. The element alone names the vendor.
    expect(evaluateOverlay(signals)).toEqual([{ vendor: "accessiBe", widgetOnPage: true }]);
  });

  it("stays silent about the look-alikes beside it", () => {
    // #ae_app without the vendor's own children, .access-widget-ui as a
    // class, and the site's own text-size buttons.
    expect(signals.markers).toEqual(["access-widget-ui"]);
  });

  it("adds nothing to the findings: the widget element is not carded", () => {
    expect(findings.filter((f) => f.selector.includes("access-widget-ui"))).toEqual([]);
  });

  it("says nothing at all on a page with no overlay", async () => {
    await scanFixture("qa-dialog-good.html");
    const quiet = lastRender!.domSignals.overlay;
    expect(quiet.markers).toEqual([]);
    expect(evaluateOverlay(quiet)).toEqual([]);
  }, 180_000);
});

// Three places where a correct page used to be failed: a pale line round a
// button that already says what it is, a wide data table, and an open dialog
// that keeps Tab inside. Each correct case stands beside the fault nearest to
// it, so a rule that went quiet altogether fails here too.
//
// Pages with no fixture file of their own are written to a temporary folder,
// so that "the same page plus a banner" is made from the page itself.
describe("correct pages near a fault: borders, wide tables, open dialogs", () => {
  async function scanHtml(name: string, html: string) {
    const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(path.join(tmpdir(), "a11y-fixture-"));
    try {
      writeFileSync(path.join(dir, name), html);
      const findings = await scanFixture(path.relative(path.resolve("public"), path.join(dir, name)));
      return { findings, render: lastRender! };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const page = (style: string, body: string) =>
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>A small page</title><style>${style}</style></head><body><main><h1>A small page</h1>${body}</main></body></html>`;

  it("judges a control's border against what is really behind it, and only where the border is needed", async () => {
    const { findings, render } = await scanHtml(
      "borders.html",
      page(
        `body { margin: 0; background: #070452; color: #fff; font: 18px sans-serif; }
         .panel { background: rgba(255, 255, 255, 0.1); padding: 24px; }
         .fade { background: linear-gradient(#070452, #5a5a9a); padding: 24px; }
         input, button { display: block; margin: 16px; height: 44px; min-width: 44px; background: transparent; color: #fff; border: 1px solid #3c3a7d; }
         #clear { border-color: #aaaad2; }
         .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }`,
        `<div class="panel">
           <input id="clear" aria-label="Name">
           <input id="faint" aria-label="Email">
           <button id="words" type="button">Save</button>
           <button id="icon" type="button" aria-label="Search"><svg width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="none" stroke="#fff" stroke-width="2"/></svg></button>
           <button id="blank" type="button"><span class="sr">Navy</span></button>
         </div>
         <div class="fade"><input id="over-gradient" aria-label="City"></div>`
      )
    );
    const samples = render.controlBoundaries!.samples;
    const read = (id: string) => samples.find((s) => s.selector === `#${id}`)!;
    expect(read("faint").surfaceStack).toEqual(["rgba(255, 255, 255, 0.1)", "rgb(7, 4, 82)"]);
    expect(["words", "icon"].map((id) => read(id).showsContent)).toEqual([true, true]);
    expect(["faint", "blank"].map((id) => read(id).showsContent)).toEqual([false, false]);
    expect(read("over-gradient").surfaceHasImage).toBe(true);

    const cards = findings.filter((f) => f.ruleId === "control-faint-boundary");
    expect(cards.map((f) => f.selector)).toEqual(["#faint"]);
    // The pale field and the button with nothing in it.
    expect(cards[0].description).toContain("2 form controls");
    expect(render.incompleteChecks).not.toContain("control boundaries");
  }, 180_000);

  it("says the border check did not finish when a page has more fields than it reads", async () => {
    const field = (i: number) => `<input aria-label="Field ${i}">`;
    const { findings, render } = await scanHtml(
      "many-fields.html",
      page(
        "input { border: 1px solid #555; background: #fff; }",
        // Labelled buttons first: they are not judged and use up nothing.
        `<button type="button">Save</button>${Array.from({ length: 41 }, (_, i) => field(i + 1)).join("\n")}`
      )
    );
    expect(findings.find((f) => f.ruleId === "control-faint-boundary")).toBeUndefined();
    expect(render.controlBoundaries!.limitReached).toBe(true);
    expect(render.incompleteChecks).toContain("control boundaries");
  }, 180_000);

  it("lets a wide data table and a diagram make the page scroll at 320px", async () => {
    const findings = await scanFixture("qa-mobile-good.html");
    const reflow = lastRender!.mobileSignals.reflow320!;
    // The page does scroll, so the silence below is a decision.
    expect(reflow.documentScrollWidth).toBeGreaterThan(600);
    expect(reflow.overflowingElements).toEqual([]);
    expect(reflow.exemptContentOnly).toBe(true);
    expect(findings.filter((f) => f.wcagCriterion === "1.4.10")).toEqual([]);
  }, 180_000);

  it("names a fixed 600px banner on that same page, and nothing else", async () => {
    const { readFileSync } = await import("node:fs");
    const good = readFileSync(path.resolve("public/qa-mobile-good.html"), "utf8");
    const banner = '<div id="fixed-banner" style="width: 600px; background: #dde6f0">Free delivery this week</div>';
    expect(good).toContain('<div class="actions">');
    const { findings } = await scanHtml(
      "banner.html",
      good.replace('<div class="actions">', `${banner}<div class="actions">`)
    );
    const reflow = findings.filter((f) => f.wcagCriterion === "1.4.10");
    expect(reflow).toHaveLength(1);
    expect(reflow[0].ruleId).toBe("mobile-horizontal-scroll");
    expect(reflow[0].elementSnippet).toContain("fixed-banner");
  }, 180_000);

  it("still fails a page whose wide table pushes its paragraphs out with it", async () => {
    const cells = (tag: string) => Array.from({ length: 5 }, (_, i) => `<${tag}>Column ${i + 1}</${tag}>`).join("");
    const { findings } = await scanHtml(
      "pushed.html",
      page(
        "body { margin: 0; } .box { width: max-content; min-width: 100%; } table { width: 640px; } p { max-width: 640px; }",
        `<div class="box" id="box"><p>${"These words run on past the edge of the screen. ".repeat(6)}</p>
         <table><tr>${cells("th")}</tr><tr>${cells("td")}</tr></table></div>`
      )
    );
    const reflow = findings.filter((f) => f.wcagCriterion === "1.4.10");
    expect(reflow).toHaveLength(1);
    expect(reflow[0].elementSnippet).toContain('id="box"');
  }, 180_000);

  it("draws no trap and no jump from a dialog that keeps Tab inside and closes on Escape", async () => {
    await scanFixture("qa-dialog-good.html");
    const { keyboardNav, dialogKeyboard } = lastRender!;
    // The walk did go round the two buttons to the end.
    expect(keyboardNav.reachedEnd).toBe(false);
    expect([...new Set(keyboardNav.stops.slice(-6).map((s) => s.selector))].sort()).toEqual(["#close", "#ok"]);
    expect(evaluateKeyboardNav(keyboardNav).map((f) => f.ruleId)).toContain("keyboard-focus-trap");

    expect(dialogKeyboard.map((d) => [d.selector, d.closedByEscape])).toEqual([["#dlg", true]]);
    const ids = evaluateKeyboardNav(keyboardNav, dialogKeyboard).map((f) => f.ruleId);
    expect(ids).not.toContain("keyboard-focus-trap");
    expect(ids).not.toContain("keyboard-focus-order");
  }, 180_000);

  it("draws no trap from a banner whose own button closes it", async () => {
    await scanFixture("qa-dialog-exit.html");
    const { keyboardNav, dialogKeyboard } = lastRender!;
    expect(dialogKeyboard[0]?.keyboardExit).toBeTruthy();
    expect(evaluateKeyboardNav(keyboardNav, dialogKeyboard).map((f) => f.ruleId)).not.toContain("keyboard-focus-trap");
  }, 180_000);

  it("gives the dialog nobody can leave exactly one critical card", async () => {
    await scanFixture("qa-dialog-trap.html");
    const { keyboardNav, dialogKeyboard, domSignals, dialogOpeners } = lastRender!;
    const cards = [
      ...evaluateKeyboardNav(keyboardNav, dialogKeyboard),
      ...evaluateDialogs(domSignals.dialogs, dialogKeyboard, dialogOpeners ?? []),
    ].filter((f) => f.severity === "critical");
    expect(cards.map((f) => f.ruleId)).toEqual(["dialog-keyboard-trap"]);
  }, 180_000);

  it("does not call an editor that types a tab a trap, and does call a plain field one", async () => {
    const holdTab = (id: string) =>
      `<script>document.getElementById("${id}").addEventListener("keydown", function (e) { if (e.key === "Tab") e.preventDefault(); });</script>`;
    const editor = await scanHtml(
      "editor.html",
      page("", `<a href="#code">Code</a><div id="code" contenteditable="true" role="textbox" aria-label="Code">let a = 1;</div>${holdTab("code")}`)
    );
    expect(editor.render.keyboardNav.stopContext?.editors).toEqual(["#code"]);
    expect(editor.findings.map((f) => f.ruleId)).not.toContain("keyboard-focus-trap");
    // The walk never got past it, and the report says so.
    expect(editor.render.incompleteChecks).toContain("keyboard navigation");

    const field = await scanHtml(
      "field.html",
      page("", `<a href="#name">Name</a><input id="name" aria-label="Name">${holdTab("name")}`)
    );
    expect(field.findings.find((f) => f.ruleId === "keyboard-focus-trap")?.selector).toBe("#name");
  }, 240_000);
});
