import { describe, it, expect, beforeAll } from "vitest";
import path from "node:path";
import { renderAndScan } from "../src/services/render/renderPage.js";
import { buildManualChecks } from "../src/services/manualChecks/buildManualChecks.js";
import type { ManualCheck } from "../src/types/report.js";

// The manual checks, read off two real pages in a real browser.
//
// The unit tests hand the builder its signals. These prove the signals are
// what the renderer collects: that a carousel on a page is seen as one, that
// a form's labels arrive as the page wrote them, and, the half that matters
// most, that a page with no media is given no check about captions and a
// page with no form is given none about forms. Read over file://, like the
// other fixtures.

async function checksFor(name: string): Promise<ManualCheck[]> {
  const url = "file://" + path.resolve(`public/${name}`);
  const r = await renderAndScan(url, undefined, 90_000);
  return buildManualChecks({
    url: r.finalUrl,
    dom: r.domSignals,
    keyboard: r.keyboardNav,
    formErrors: r.formErrors,
    dialogsProbed: r.dialogKeyboard.length,
    disclosuresPressed: r.activation?.results.length,
  });
}

const ids = (checks: ManualCheck[]) => checks.map((c) => c.id);
const byId = (checks: ManualCheck[], id: string) => {
  const found = checks.find((c) => c.id === id);
  if (!found) throw new Error(`no ${id} check; got ${ids(checks).join(", ")}`);
  return found;
};

describe("qa-manual-checks.html: a page with a form and images", () => {
  let checks: ManualCheck[] = [];
  beforeAll(async () => {
    checks = await checksFor("qa-manual-checks.html");
  }, 120_000);

  it("writes the form checks about this page's own form and fields", () => {
    for (const id of ["form-labels", "form-errors", "form-keyboard"]) {
      const check = byId(checks, id);
      expect(check.targets[0].selector).toBe("#contact-form");
      expect(check.targets[0].detail).toContain("Your name, Email address and Message");
      expect(check.targetCount).toBe(1);
    }
    expect(byId(checks, "form-labels").found).toContain("1 form with 3 visible fields");
    expect(byId(checks, "form-errors").steps.join(" ")).toContain('Type anna@ in "Email address"');
  });

  it("writes the description review about this page's own images", () => {
    const check = byId(checks, "image-alt-quality");
    expect(check.targets.map((t) => t.selector)).toEqual(["#logo", "#hero"]);
    expect(check.targets.map((t) => t.label)).toEqual(['"Kettle and Co home"', '"A red enamel kettle on a gas hob"']);
    expect(check.targets[0].detail).toContain("inside a link or a button");
    expect(byId(checks, "image-decorative").targets.map((t) => t.selector)).toEqual(["#divider"]);
  });

  it("finds each component on the page and writes its keyboard test", () => {
    expect(byId(checks, "dialog-keyboard").targets.map((t) => t.selector)).toEqual(expect.arrayContaining(["#open-news", "#news"]));
    expect(byId(checks, "dialog-keyboard").steps[0]).toContain('"Get the newsletter"');
    expect(byId(checks, "widget-menu").targets.map((t) => t.selector)).toEqual(["#sort", "#menu-button"]);
    expect(byId(checks, "widget-tabs").targets[0].label).toContain("Kettle sizes");
    expect(byId(checks, "widget-carousel").targets[0].label).toContain("Customer photos");
    expect(byId(checks, "widget-disclosure").targets[0].label).toContain("How long is delivery");
    // The menu button is a menu, not also a folded section.
    expect(byId(checks, "widget-disclosure").targets.map((t) => t.selector)).not.toContain("#menu-button");
    expect(byId(checks, "widget-disclosure").targets.map((t) => t.selector)).not.toContain("#sort");
  });

  it("writes the page-wide checks from what the scan measured here", () => {
    expect(byId(checks, "keyboard-order").found).toMatch(/recorded \d+ stops/);
    expect(byId(checks, "keyboard-order").found).toContain('"Skip to content"');
    expect(byId(checks, "screen-reader").steps.join(" ")).toContain('"Kettles made to last" as the main one');
  });

  it("writes nothing about captions, audio description or transcripts: the page has no media", () => {
    expect(ids(checks).filter((id) => id.startsWith("media-"))).toEqual([]);
  });

  it("writes nothing about a suggestion field or a slider: the page has neither", () => {
    expect(ids(checks)).not.toContain("widget-combobox");
    expect(ids(checks)).not.toContain("widget-slider");
  });
});

describe("qa-manual-checks-media.html: a page with video and audio and nothing else", () => {
  let checks: ManualCheck[] = [];
  beforeAll(async () => {
    checks = await checksFor("qa-manual-checks-media.html");
  }, 120_000);

  it("asks about the two videos with sound, and says which has a captions track", () => {
    const check = byId(checks, "media-captions");
    expect(check.targets).toEqual([
      { selector: "#tour", label: 'the video "Factory tour"', detail: "Has no captions track." },
      { selector: "#recipe", label: 'the video "Descaling a kettle"', detail: "Has a captions track." },
    ]);
    expect(check.found).toContain("1 of 2 on the page itself with a captions track");
    expect(ids(checks)).toContain("media-audio-description");
  });

  it("leaves the muted background video out", () => {
    expect(byId(checks, "media-captions").targets.map((t) => t.selector)).not.toContain("#loop");
  });

  it("asks for the transcript of the audio recording", () => {
    expect(byId(checks, "media-transcript").targets).toEqual([{ selector: "#podcast", label: 'the audio "Interview with the founder"' }]);
  });

  it("writes nothing about forms, images, dialogs or other components: the page has none", () => {
    expect(ids(checks).filter((id) => /^(form-|image-|widget-|dialog-)/.test(id))).toEqual([]);
  });
});
