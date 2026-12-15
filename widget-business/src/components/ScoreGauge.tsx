import { t, tf } from "../lib/strings";
import { getLang } from "../lib/i18n";
import { createContext, useContext, useState, type ReactNode } from "react";
import { SeverityTag } from "./SeverityTag";
import type { AccessibilityFinding, ManualCheck } from "../api/scanClient";
import { HandChecks } from "./HandChecks";
import { Icon } from "./Icon";
import { groupFindings } from "./FindingsList";
import { plainForRule } from "../lib/wcagPlain";
import { openFinding } from "../lib/openFinding";
import { useReportView } from "./ReportViewContext";

// The spark demo sets the issues as rows under column heads.
const SPARK = import.meta.env.MODE === "spark";

/* The way to the checks by hand, given by the chat, which owns the
   section. When set, How the score works gets a second column explaining
   the checks over a button that opens them. */
/* In the chat: the way to the checks by hand under the score. `open` shows
   the Checks by hand section in the thread; the spark look opens `checks`
   in place, as a drawer. */
export const ScoreHandChecks = createContext<{ open: () => void; checks: ManualCheck[]; pageUrl?: string } | null>(null);

const SEVERITY_LABEL: Record<AccessibilityFinding["severity"], string> = {
  critical: "Fix first",
  serious: "Fix soon",
  moderate: "Fix eventually",
  minor: "Minor polish",
};

// How many groups the preview beside the dial shows before the full list
// further down the report takes over. Three matches what a reader can
// scan in the time it takes to look at the dial next to it.
const PREVIEW_LIMIT = 3;

// Each line states a judgement and stops. The number above has already made
// the point, and a sentence that softens it reads as an apology for the
// measurement.
//
// The register is British deadpan: understatement, mock formality, the
// occasional absurd comparison delivered perfectly straight. One rule holds
// across all of it, and it is not negotiable. The joke is always at the
// expense of the design, or of the comfortable assumption behind it. It is
// never at the expense of the people the site turns away, who are the reason
// any of this exists and are not a punchline.
//
// The top band carries a second constraint. A scan reaches perhaps half of
// what is wrong, so "faultless" and "nobody is turned away" were claims this
// tool is not entitled to make on the evidence it has. The good lines say what
// was looked for and found clean, and stop there.
export const SUMMARIES: Record<"good" | "middling" | "poor", string[]> = {
  // One plain line per band, said beside the number: what the scan found
  // in that range. It names the range itself, so the
  // band needs no label of its own.
  good: ["A score of 90 or more means the findings cost 10 points or fewer."],
  middling: ["A score from 70 to 89 means the findings cost 11 to 30 points."],
  poor: ["A score below 70 means the findings cost more than 30 points."],
};

/**
 * Picks one line for this report.
 *
 * Deterministic on the scan timestamp rather than random, and that matters:
 * Math.random() here would deal a new verdict on every React re-render, so the
 * headline would change each time someone expanded a finding. Keyed this way
 * it is fixed for a given report and different for the next one.
 */
export function scoreSummary(score: number, seed: string): string {
  const band = score >= 90 ? "good" : score >= 70 ? "middling" : "poor";
  const lines = SUMMARIES[band];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return lines[Math.abs(hash) % lines.length];
}

/* The score caveat is a honesty fixture — single-sourced so the business
   card and the professional summary can never drift apart on what the
   number means. */
/* How the score works, as separate paragraphs rather than one block: each
   is a fact that changes what the number means, and the last one stops
   somebody quoting 87 as proof of compliance. True to scoreFindings
   (backend/src/services/merge/scoring.ts), which is the one place that
   knows. axe's best-practice rules count with no criterion at all. What is
   left out is what scoreFindings and summarizeSeverity leave out: design
   notes, dark patterns, AAA, WCAG 2.2-only criteria, and every AI review
   finding (one repair would be billed twice when the model retold a rule's
   finding). computeScore caps each severity's penalty; the note leaves the caps
   out to stay short. English keys; the screen and the plain-text summary render them through
   t(), the email stays English for now. Keep
   backend/src/services/mail/sendReport.ts in step. */
export const SCORE_POINTS = [
  "Each issue deducts points: critical 10, serious 5, moderate 2, minor 1.",
  "The score excludes design notes, misleading patterns, AAA and WCAG 2.2 checks, and AI findings.",
  "A scan catches a third to half of issues. A person has to find the rest and verify AI findings.",
];

/* A heading in the plain-text summary takes a colon, and French sets a
   no-break space before it. */
function asHeading(text: string): string {
  return `${text}${getLang() === "fr" ? "\u00a0:" : ":"}`;
}

/* The same words for the plain-text summary – one source, so the copied
   text and the screen can never disagree about what the score means. A
   heading and one point a line, as in the email: run together, "It" in the
   first sentence read as the last issue in the list above it. A function,
   not a constant, so it is in the reader's language at the moment of
   copying. */
export function scoreCaveatLines(): string[] {
  return [asHeading(t("How the score works")), ...SCORE_POINTS.map((p) => `- ${t(p)}`)];
}

// A plain-text version of the same verdict, for pasting into an email or
// a message to whoever owns the fix — no HTML, no table, nothing that
// depends on this widget's own rendering to make sense. groupFindings and
// SEVERITY_LABEL are the same ones the score preview above uses, so the
// two can never say something different about the same finding.
export function buildPlainSummary({
  url,
  seed,
  score,
  allFindings,
}: {
  url: string;
  seed: string;
  score: number;
  allFindings: AccessibilityFinding[];
}): string {
  const grouped = groupFindings(allFindings);
  const lang = getLang();
  const scannedAt = new Date(seed).toLocaleDateString(lang === "en" ? "en-GB" : lang, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const lines = [
    tf("Accessibility scan: {url}", { url }),
    tf("Scanned {date}", { date: scannedAt }),
    "",
    tf("Score: {score}/100", { score }),
    t(scoreSummary(score, seed)),
    "",
  ];
  if (grouped.length === 0) {
    lines.push(t("The scan found nothing to fix."));
  } else {
    lines.push(asHeading(t("Findings, most severe first")));
    for (const group of grouped) {
      const rep = group[0];
      const plain = plainForRule(rep.ruleId);
      const title = plain?.plain ?? rep.title ?? rep.description;
      const count = group.length > 1 ? ` (${group.length}×)` : "";
      lines.push(`- [${t(SEVERITY_LABEL[rep.severity])}] ${title}${count}`);
    }
  }
  lines.push("", ...scoreCaveatLines());
  return lines.join("\n");
}

/* Best-practice rules with no numbered criterion arrive as the literal
   "WCAG (see rule help)": not a criterion, so treated as none. */
function criterionOf(rep: AccessibilityFinding): string | null {
  return rep.wcagCriterion && rep.wcagCriterion !== "N/A"
    ? (rep.wcagCriterion.match(/^\d\.\d+\.\d+/)?.[0] ?? null)
    : null;
}

/* The band as its range, not an adjective: "middling" tells a reader
   nothing about where the line sits. */
const BAND_WORD = (score: number) =>
  score >= 90 ? "90 or more" : score >= 70 ? "70 to 89" : "under 70";

/* The score's figure: a disc in perspective on its axis, crossed by two
   lines, one sector filled. One figure for every score,
   in place of a numeral per digit; the number itself is set under it. */
const SCORE_FIGURE: ReactNode = (
  <>
    <ellipse cx="50" cy="50" rx="41" ry="17" />
    <path d="M50 5V95 M4 40L96 60 M4 60L96 40" />
    <path d="M50 50L88 42a41 17 0 0 1 0 16Z" fill="currentColor" />
  </>
);

export function ScoreGauge({
  score,
  seed,
  findings,
  url,
  allFindings,
  total,
  tookSeconds,
  warning,
}: {
  score: number;
  /* Checks that did not finish, said as the key's third column beside
     Score … and What the score counts: it qualifies the score, so it stands with
     the key rather than in a bubble under it. */
  warning?: { title: string; subtitle: string };
  /* For the run pills beside the dial: how many issues, and how long it
     took. Both come from the report rather than being recounted here. */
  total: number;
  tookSeconds: number | null;
  // The scan timestamp. Fixes which line this report gets, so it stays put
  // across re-renders and changes for the next scan.
  seed: string;
  // The accessibility-category findings, for the preview beside the dial.
  // The full, expandable list further down the report is still the one
  // source of truth — this is a glance at what it holds, not a second
  // copy of it, so it carries no selector and no disclosure of its own.
  findings: AccessibilityFinding[];
  // For the plain-text copy button: the scanned address, and every
  // category of finding (not just accessibility) — a summary meant to be
  // pasted to a colleague undersells the report if it silently drops the
  // dark-pattern and design-clarity findings the page below still shows.
  url: string;
  allFindings: AccessibilityFinding[];
}) {
  const { inChat } = useReportView();
  const [copied, setCopied] = useState(false);
  const grouped = groupFindings(findings);
  const handChecks = useContext(ScoreHandChecks);
  const [handOpen, setHandOpen] = useState(false);
  const preview = grouped.slice(0, PREVIEW_LIMIT);
  /* The same answer the report-actions panel gets, from the same shared
     helper — computing it twice would be two places to disagree. */
  const issuesId = inChat ? "a11y-sum-issues-heading-chat" : "a11y-sum-issues-heading";

  /* "Do this first" — the one fix that settles the most at once.
   *
   * The anti-pattern is opening on a list
   * of 34 findings with no order of attack. Instead the band states what one
   * fix settles.
   *
   * The claim has to be provable, because this report's own rule is that a
   * statement is unhedged only when it is true by construction. It is: a
   * group here is ONE fault with N instances — groupFindings keys on ruleId —
   * so fixing it does resolve all N. That is a weaker claim than
   * "the shared header", which groups by component and needs selector
   * analysis in the scanner; this one needs nothing the widget does not
   * already have, and it does not overstate.
   *
   * Only critical and serious count. "Do this first" is advice about order of
   * attack, and a minor issue is never the thing to do first however many
   * times it occurs.
   */

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(buildPlainSummary({ url, seed, score, allFindings }));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked — nothing to fall back to here since this
      // button has no visible text field the way the statement's does;
      // failure is silent rather than throwing.
    }
  }
  return (
    <div className="a11y-score">
      {/* Professional mode gets an explicit results header in this slot
          (App.tsx); business mode had none, which left heading navigation
          with no way to jump straight to the score at all. */}
      {/* Kept for heading navigation, not shown. */}
      <h2
        className="a11y-section-title a11y-sr-only"
        id="a11y-score-heading"
        data-nav-label={t("Score")}
      >
        {t("Your score")}
      </h2>

      <div className="a11y-sum-grid a11y-sum-specimen">
        {/* Plain text, not the report's own HTML: the point is to leave the
            widget entirely, an email or a message to whoever owns the fix. */}
        {!inChat && (
          <div className="a11y-sum-actions">
            <button type="button" className="a11y-show-all a11y-score-copy" onClick={copySummary}>
              {copied ? t("Copied") : t("Copy summary as plain text")}
            </button>
            <span className="a11y-sr-only" role="status">
              {copied ? t("Summary copied to the clipboard.") : ""}
            </span>
          </div>
        )}

        <section className="a11y-sum-run" aria-labelledby="a11y-sum-run-heading">
          <h3 className="a11y-sr-only" id="a11y-sum-run-heading">{t("Scan summary")}</h3>

          {/* The poster panel. One label carries the whole thing, and every
              part inside it is hidden: the mark and the corner type repeat
              what the label says. */}
          <div
            className="a11y-sum-poster"
            data-band="geometry"
            style={{ maxWidth: 320 }}
            role="img"
            aria-label={
              tookSeconds != null
                ? tf("Score {score} out of 100, {band}. Issues found: {count}, in {seconds} seconds.", {
                    score,
                    band: t(BAND_WORD(score)),
                    count: findings.length,
                    seconds: tookSeconds,
                  })
                : tf("Score {score} out of 100, {band}. Issues found: {count}.", {
                    score,
                    band: t(BAND_WORD(score)),
                    count: findings.length,
                  })
            }
          >
            <svg
              className="a11y-sum-poster-art"
              viewBox="0 0 100 100"
              aria-hidden="true"
              focusable="false"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            >
              <g transform="translate(10 0) scale(0.8)">{SCORE_FIGURE}</g>
            </svg>
            <span
              className="a11y-sum-poster-head"
              style={{ inset: "auto 0 8%", alignItems: "center", textAlign: "center" }}
              aria-hidden="true"
            >
              <span className="a11y-sum-poster-title" style={{ width: "auto", fontSize: "max(14px, 5.5cqi)" }}>
                {t("Your score")}
              </span>
              <span className="a11y-sum-poster-num" style={{ fontSize: "max(22px, 8cqi)" }}>{score}</span>
            </span>
          </div>

          {/* What the range means, the line under the number. */}
          <p className="a11y-sum-verdict">{t(scoreSummary(score, seed))}</p>
        </section>

        {preview.length === 0 ? (
          <p className="a11y-score-clean">{t("The scan found nothing to fix.")}</p>
        ) : (
          <section className="a11y-sum-issues" aria-labelledby={issuesId}>
            <h3 className="a11y-sum-label" id={issuesId}>
              {findings.length === 1 ? t("1 issue found") : tf("{count} issues found", { count: findings.length })}
            </h3>
            {/* The heads repeat what each row already says (its number, its
                words, its pills), so a screen reader skips them. */}
            {SPARK && (
              <div className="a11y-sum-spec-heads" aria-hidden="true">
                <span>WCAG</span>
                <span>{t("Issue")}</span>
                <span>{t("Elements")}</span>
                <span>{t("Severity")}</span>
              </div>
            )}
            {/* role="list" said out loud: WebKit drops the list role from a
                list drawn without markers. */}
            {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
            <ul className="a11y-sum-specs" role="list">
              {preview.map((group) => {
                const rep = group[0];
                const title = plainForRule(rep.ruleId)?.plain ?? rep.title ?? rep.description;
                const crit = criterionOf(rep);
                // The card's square at the left: the first place in the
                // group the scanner could picture. Decorative here (alt=""):
                // the title beside it names the fault, and the opened
                // finding shows the picture with its outline.
                const shot = group.find((f) => f.elementScreenshot)?.elementScreenshot;
                return (
                  <li key={rep.id} className="a11y-sum-spec" data-shot={shot ? "" : undefined}>
                    {shot && (
                      <img className="a11y-sum-spec-shot" src={`data:image/jpeg;base64,${shot}`} alt="" />
                    )}
                    <div className="a11y-sum-spec-body">
                      <a
                        className="a11y-sum-spec-title"
                        href={`#a11y-finding-${rep.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          openFinding(e.currentTarget, rep.id);
                        }}
                      >
                        {title}
                      </a>
                      {/* Under the words, the criterion, the severity and
                          the places, each a small outlined pill. */}
                      <p className="a11y-sum-spec-cap">
                        {crit && <span className="a11y-sum-spec-pill a11y-sum-spec-crit">{crit}</span>}
                        <span className="a11y-sum-spec-pill">
                          <SeverityTag severity={rep.severity} label={t(SEVERITY_LABEL[rep.severity])} />
                        </span>
                        {group.length > 1 && (
                          <span className="a11y-sum-spec-pill">{tf("{count} elements", { count: group.length })}</span>
                        )}
                      </p>
                    </div>
                    {/* Shown on hover and focus; the title above is the link's name. */}
                    <span className="a11y-sum-spec-go" aria-hidden="true">{t("See the finding")}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* What the score counts, the warning and the way to the checks by
            hand are one short list with no titles. The warning is a
            status, so it waits its turn to be read. */}
        <div className="a11y-sum-plains">
          <div className="a11y-sum-plain">
            <ul className="a11y-sum-notes" aria-label={t("How the score works")}>
              {SCORE_POINTS.map((point) => (
                <li key={point} className="a11y-sum-plain-text">{t(point)}</li>
              ))}
              {warning && (
                <li className="a11y-sum-plain-text">
                  <span role="status" className="a11y-sum-plain-text">{warning.title} {warning.subtitle}</span>
                </li>
              )}
              {handChecks && !SPARK && (
                <li className="a11y-sum-plain-text a11y-sum-hand">
                  <button type="button" className="a11y-btn a11y-chat-handchecks" onClick={handChecks.open}>
                    {t("Checks to do by hand")}
                  </button>
                </li>
              )}
            </ul>
          </div>
        </div>
        {handChecks && SPARK && (
          <div className="a11y-hand-drawer" data-open={handOpen ? "" : undefined}>
            <button
              type="button"
              className="a11y-hand-drawer-q"
              aria-expanded={handOpen}
              aria-controls="a11y-hand-score-body"
              onClick={() => setHandOpen((v) => !v)}
            >
              <span className="a11y-hand-drawer-title">{t("Checks to do by hand")}</span>
              <Icon name="caret--down" className="a11y-hand-drawer-caret" />
            </button>
            <div className="a11y-hand-drawer-body" id="a11y-hand-score-body" hidden={!handOpen}>
              <HandChecks checks={handChecks.checks} pageUrl={handChecks.pageUrl} idBase="a11y-hand-score" bare />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* Kept out of the render: the pill says the band in a word, and the same
   thresholds already live in BAND_WORD, so this is the one place that turns
   them into the capitalised label the pill shows. */
function scoreBandLabel(score: number): string {
  return score >= 90 ? "Good" : score >= 70 ? "Needs work" : "Failing";
}
