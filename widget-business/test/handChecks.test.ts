import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { digestAudit, digestReport } from "../src/lib/reportDigest";
import { PAGE_ORDER, SHOWABLE, sectionForCommand } from "../src/lib/sections";
import { CHROME_KEYS } from "../src/lib/strings";
import { STRINGS_DE } from "../src/lib/strings.de";
import { STRINGS_ES } from "../src/lib/strings.es";
import { STRINGS_FR } from "../src/lib/strings.fr";
import type { AccessibilityReport, ManualCheck, SiteAudit } from "../src/api/scanClient";

/**
 * Checks by hand: the section, the assistant's copy of it, and its labels.
 *
 * The checks themselves are written and tested on the server
 * (backend/test/manualChecks.test.ts). What the widget owns is where they
 * are shown, what the assistant is told about them, and the words round
 * them, in four languages.
 */

const check: ManualCheck = {
  id: "form-errors",
  title: "Send each form with wrong answers",
  criteria: [
    { id: "3.3.1", name: "Error Identification", level: "A" },
    { id: "3.3.3", name: "Error Suggestion", level: "AA" },
  ],
  found: "The scan found 1 form on this page that can be filled in wrongly and did not send it.",
  why: "The scan sends a form empty, once.",
  needs: "A mouse and a keyboard.",
  targets: [
    { selector: "form#contact", label: 'the form "Contact"', detail: "Fields: Name and Email." },
    { selector: "form#a" },
    { selector: "form#b" },
    { selector: "form#c" },
  ],
  targetCount: 6,
  steps: ["Leave every field empty and press the button that sends it.", 'Type anna@ in "Email" and send the form again.'],
  pass: "Each error is written beside its field.",
  fail: "The form does nothing.",
};

function report(manualChecks?: ManualCheck[]): AccessibilityReport {
  return {
    url: "https://shop.example/contact",
    scannedAt: "2026-11-29T10:00:00.000Z",
    score: 80,
    summary: { critical: 0, serious: 0, moderate: 0, minor: 0, total: 0 },
    categorySummary: { accessibility: 0, designClarity: 0, darkPattern: 0 },
    findings: [],
    ...(manualChecks ? { manualChecks } : {}),
    meta: { axeVersion: "1", renderTimeMs: 1, aiReviewTimeMs: 0, aiReviewStatus: "disabled_by_request" },
  } as AccessibilityReport;
}

describe("the section", () => {
  it("stands after the designer-and-developer list in the page's order", () => {
    expect(PAGE_ORDER.indexOf("handchecks")).toBe(PAGE_ORDER.indexOf("team") + 1);
  });

  it("can be asked for in the conversation, by its own command", () => {
    expect(sectionForCommand("/handchecks")).toBe("handchecks");
    expect(SHOWABLE.find((s) => s.key === "handchecks")?.label()).toBe("Checks by hand");
  });

  it("is a section the assistant's show_section tool knows", () => {
    // The tool's enum is the widget's section keys (sections.ts says the two
    // lists must stay in step); a key the tool lacks can never be shown.
    const prompt = fs.readFileSync(path.resolve(__dirname, "../../backend/src/services/chat/chatPrompt.ts"), "utf8");
    expect(prompt).toContain('"handchecks"');
    expect(prompt).toContain("handchecks:");
  });
});

describe("what the assistant is told", () => {
  it("gets each check with its steps and the first few places", () => {
    const digest = digestReport(report([check]));
    expect(digest.checksToDoByHand).toHaveLength(1);
    const told = digest.checksToDoByHand![0];
    expect(told.check).toBe("Send each form with wrong answers");
    expect(told.criteria).toEqual(["3.3.1 Error Identification (A)", "3.3.3 Error Suggestion (AA)"]);
    expect(told.steps).toEqual(check.steps);
    expect(told.places).toBe(6);
    expect(told.where).toEqual(['the form "Contact" form#contact', "form#a", "form#b"]);
    expect(told.passesWhen).toBe(check.pass);
    expect(told.failsWhen).toBe(check.fail);
  });

  it("is told nothing where the scan wrote no check", () => {
    expect(digestReport(report()).checksToDoByHand).toBeUndefined();
  });

  it("gets a site's checks with the pages each applies to", () => {
    const audit = {
      entryUrl: "https://shop.example/",
      scannedAt: "2026-11-29T10:00:00.000Z",
      pagesScanned: 2,
      pagesFailed: 0,
      averageScore: 80,
      pages: [],
      siteWide: [],
      conformance: { standard: "WCAG 2.1 AA", failed: 0, noIssuesFound: 0, needsReview: 0, total: 0, failedByLevel: { A: 0, AA: 0 }, criteria: [] },
      manualChecks: [
        {
          ...check,
          writtenFor: "https://shop.example/contact",
          pages: [{ url: "https://shop.example/contact", targetCount: 6, targets: check.targets.slice(0, 3) }],
        },
      ],
    } as unknown as SiteAudit;
    const told = digestAudit(audit).checksToDoByHand![0];
    expect(told.stepsWrittenFor).toBe("https://shop.example/contact");
    expect(told.pages).toEqual(["https://shop.example/contact"]);
  });
});

describe("the labels round the checks", () => {
  const LABELS = [
    "Checks by hand",
    "There is 1 check to do by hand on this page",
    "There are {count} checks to do by hand on this page",
    "There is 1 kind of check to do by hand on this site",
    "There are {count} kinds of check to do by hand on this site",
    "Written from what the scan saw on this page. Not findings, and not part of the score.",
    "Written from what the scan saw on each page. Not findings, and not part of the score.",
    "Checks to do by hand",
    "Why a person checks this",
    "What you need",
    "Where on the page",
    "Steps",
    "Passes when",
    "Fails when",
    "and {count} more on the page",
    "Written for {url}. Do the same on each page in the list.",
  ];

  it("are registered, and translated into German, Spanish and French", () => {
    for (const key of LABELS) {
      expect(CHROME_KEYS, `not in CHROME_KEYS: ${key}`).toContain(key);
      for (const [code, strings] of [["de", STRINGS_DE], ["es", STRINGS_ES], ["fr", STRINGS_FR]] as const) {
        expect((strings as Record<string, string>)[key], `${code} lacks: ${key}`).toBeTruthy();
      }
    }
  });

  it("keep every placeholder in every language", () => {
    for (const key of LABELS) {
      const holes = key.match(/\{\w+\}/g) ?? [];
      for (const strings of [STRINGS_DE, STRINGS_ES, STRINGS_FR]) {
        for (const hole of holes) expect((strings as Record<string, string>)[key]).toContain(hole);
      }
    }
  });

  it("are used by the component, so none of them is a dead key", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../src/components/HandChecks.tsx"), "utf8");
    for (const key of LABELS) expect(src, `HandChecks does not use: ${key}`).toContain(`"${key}"`);
  });
});
