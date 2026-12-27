import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

/**
 * What the score counts is said in two places that ship separately: the
 * widget's SCORE_POINTS, on screen, and the emailed report, written here.
 * Both once said the score counts "what an automated scan can prove", while
 * AI-review findings tied to a WCAG criterion counted too; since 22 Nov 2026
 * they do not (scoring.ts). These hold the two to each other and to that.
 */

const widget = readFileSync(new URL("../../widget-business/src/components/ScoreGauge.tsx", import.meta.url), "utf8");
const mail = readFileSync(new URL("../src/services/mail/sendReport.ts", import.meta.url), "utf8");
const chatPrompt = readFileSync(new URL("../src/services/chat/chatPrompt.ts", import.meta.url), "utf8");
const reviewPrompt = readFileSync(new URL("../src/services/aiReview/buildPrompt.ts", import.meta.url), "utf8");

const block = /export const SCORE_POINTS = \[([\s\S]*?)\];/.exec(widget)?.[1] ?? "";
const points = [...block.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);

describe("how the score works", () => {
  it("is read from the widget's own list", () => {
    // A probe that finds nothing passes every check below.
    expect(points.length).toBeGreaterThanOrEqual(3);
  });

  it("is said in the email word for word", () => {
    for (const point of points) expect(mail).toContain(`"- ${point}"`);
  });

  it("is headed the same way on screen and in the email", () => {
    expect(widget).toContain('t("How the score works")');
    expect(mail).toContain('"How the score works:"');
  });

  it("gives the points each severity costs", () => {
    expect(points[0]).toMatch(/critical 10, serious 5, moderate 2, minor 1/);
  });

  it("never again claims the score is only what a scan can prove", () => {
    expect(widget).not.toMatch(/\bcan prove\b/);
    expect(widget).not.toMatch(/\bscan proves\b/);
    expect(mail).not.toMatch(/\bcan prove\b/);
  });

  // Since 22 Nov 2026 no AI judgement moves the score (scoring.ts), and the
  // copy has to say so rather than the rule it replaced.
  it("says the AI review's findings do not count, and need a person", () => {
    expect(points.find((p) => /Not scored/.test(p))).toMatch(/AI findings/);
    expect(points.find((p) => /verify AI findings/.test(p))).toMatch(/person/);
    expect(widget).not.toMatch(/count too when/);
  });

  // The assistant answers questions about the score from its prompt, and the
  // reviewer was told its findings counted, long after they stopped.
  it("is told to both models the same way", () => {
    expect(chatPrompt).toContain("AI review findings never change the score.");
    for (const prompt of [chatPrompt, reviewPrompt]) {
      expect(prompt).not.toMatch(/count only when they carry a criterion/);
      expect(prompt).not.toMatch(/counts toward/);
    }
  });
});

describe("what the AI review is told to look for", () => {
  it("does not say hover-only controls are measured elsewhere, which they are not", () => {
    expect(reviewPrompt).not.toMatch(/hover-only controls/);
  });

  it("says one thing about icon-only buttons", () => {
    expect(reviewPrompt.match(/icon-only (buttons|controls)[^.]*\./gi)).toEqual([
      expect.stringMatching(/icon-only controls, information conveyed by position/),
      "Icon-only controls are fine when they carry an accessible name.",
    ]);
  });
});
