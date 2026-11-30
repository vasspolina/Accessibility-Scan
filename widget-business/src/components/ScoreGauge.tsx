import { ScoreDial } from "./ScoreDial";
import { t, tf } from "../lib/strings";
import { getLang } from "../lib/i18n";
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { SeverityTag } from "./SeverityTag";
import type { AccessibilityFinding } from "../api/scanClient";
import { groupFindings } from "./FindingsList";
import { plainForRule } from "../lib/wcagPlain";
import { Card } from "./Card";
import { openFinding } from "../lib/openFinding";
import { useReportView } from "./ReportViewContext";

/* The way to the checks by hand, given by the chat, which owns the
   section. When set, How the score works gets a second column explaining
   the checks over a button that opens them (user's instruction, 29 Nov
   2026, "make two columns in this case and explain checks by hand feature
   above button"). */
export const ScoreHandChecks = createContext<(() => void) | null>(null);

/* The stat tiles ARE the Card component's anatomy — layer-01 fill, subtle
   hairline, 2px corner, 16px padding — so they use it rather than a div
   whose CSS restated the same inline styles. Card takes no className, so
   the flex layout rides in `style`. One quiet win: Card reads --layer-01, already bridged and
   scheme-aware, which retires the hardcoded #262626 dark overrides these
   tiles used to need. */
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
  // One plain line per band, said beside the number as what that range
  // means for visitors (user's copy, 24 Nov 2026, for the band under 70;
  // the other two follow its form). It names the range itself, so the
  // band needs no label of its own.
  good: ["A score of 90 or more means the scan found little to fix."],
  middling: ["A score from 70 to 89 means some visitors may struggle with parts of your site."],
  poor: ["A score below 70 means some visitors may be unable to use parts of your site."],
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
/* The five things a reader has to know about the number, as five things
   rather than as one paragraph.

   It was a five-sentence block sitting under the score, which is the worst
   place in the report for dense prose: it is the first thing anybody reads,
   and every sentence in it is a separate fact that changes what the number
   means. Split, each one can be taken in on its own — and the last two, the
   ones that stop somebody quoting 87 as proof of compliance, stop being the
   tail of a paragraph nobody finished. */
/* How the score works, three paragraphs in the user's words (24 Nov
   2026), true to scoreFindings
   (backend/src/services/merge/scoring.ts), which is the one place that
   knows. axe's best-practice rules count with no criterion at all. What is
   left out is what scoreFindings and summarizeSeverity leave out: design
   notes, dark patterns, AAA, WCAG 2.2-only criteria, and since 22 Nov 2026
   every AI review finding (they counted when their criterion survived the
   allow-list, which billed one repair twice when the model retold a rule's
   finding). computeScore caps each severity's
   penalty, which is why the second point exists. English keys; the screen and the plain-text summary render them through
   t(), the email stays English for now. Keep
   backend/src/services/mail/sendReport.ts in step. */
export const SCORE_POINTS = [
  "Issues cost points based on their impact on visitors. Each severity level has a maximum deduction.",
  "The score excludes design notes, misleading patterns, AAA checks, WCAG 2.2 checks and AI findings.",
  "A scan finds roughly a third to half of accessibility issues. A person needs to check for other barriers and verify AI findings. The score alone can't establish legal compliance.",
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
    lines.push(t("Nothing here needs a fix."));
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

/* The band as its range, not an adjective: "middling" told a reader
   nothing about where the line sat (user's question, 26 Aug 2026). */
const BAND_WORD = (score: number) =>
  score >= 90 ? "90 or more" : score >= 70 ? "70 to 89" : "under 70";

/* The score as a dial after the Saab night panel (user's instruction, 29 Nov
   2026, "lets create a score with referense to sab", on a plain dial with a
   needle at twelve and the figure top left, and the 1990s Saab speedometer
   whose scale is lit only as far as the needle). Taken as an idea, nothing
   copied: ticks, a needle and a black hub, ink on paper, no circle and no
   frame ("remove circle just leave dashes"); the scale
   runs 0 to 100 over 270 degrees, from the lower left clockwise to the
   lower right, and only the part up to the score is drawn, ticks and
   figures, so the missing points are the dark part of the dial. In the
   100-unit box, centre (CX, CY), radius R. */
const CX = 53;
const CY = 56;
const R = 36;
const SWEEP = 270;
const angleOf = (v: number) => -SWEEP / 2 + (SWEEP * v) / 100;
const at = (v: number, r: number): [number, number] => {
  const a = (angleOf(v) * Math.PI) / 180;
  return [CX + r * Math.sin(a), CY - r * Math.cos(a)];
};
type DialTick = { v: number; major: boolean; x1: number; y1: number; x2: number; y2: number };
type DialFigure = { v: number; x: number; y: number };
function dialParts(score: number): { ticks: DialTick[]; figures: DialFigure[] } {
  const s = Math.max(0, Math.min(100, score));
  const ticks: DialTick[] = [];
  const figures: DialFigure[] = [];
  for (let v = 0; v <= s; v += 5) {
    const major = v % 10 === 0;
    const [x1, y1] = at(v, R - 2);
    const [x2, y2] = at(v, major ? R - 7 : R - 5);
    ticks.push({ v, major, x1, y1, x2, y2 });
    if (v % 20 === 0) {
      const [x, y] = at(v, R - 13);
      figures.push({ v, x, y });
    }
  }
  return { ticks, figures };
}

/* The score as a poster panel (user's instructions, 29 Nov 2026, "design
   score like this", then "make score more like this", on frames of an
   animated poster: a near-black square in a thin yellow frame, a hairline
   crosshair with a small plus at the crossing, one flat white mark round
   it that changes form between frames, and heavy grotesque type in the
   corners that moves with each frame). Taken as a look, nothing copied.
   The crosshair and the plus are gone ("delet all lines behind the
   score", 29 Nov 2026), and the type is Serrif ("dont use this type").

   The mark is the sunburst at every score (user's instruction, 29 Nov
   2026, "use the other score diagram do not use this one", on the
   pinwheel of bars, then "Sunburst, all scores"): the bars under 70 and
   the cut ring from 70 to 89 are gone. The type stands top right, the
   scale bottom left. The drawing is aria-hidden: the panel's role="img"
   label says the score, the band and the issue count. In the 100-unit box
   of the whole panel, centre (50, 50). */
type PosterPieceSpec = { tag: "rect"; props: Record<string, string | number> };
/* Which sunburst a report draws ("show this score sometimes", 29 Nov
   2026, on the thick anticlockwise one): read from the scan's seed, so a
   report keeps its drawing between renders and roughly half of the scans
   get each. "bold" is the thick one, "fine" the thin clockwise one. */
export type PosterStyle = "bold" | "fine";
export function posterStyle(seed: string): PosterStyle {
  let hash = 7;
  for (let i = 0; i < seed.length; i++) hash = (hash * 33 + seed.charCodeAt(i)) | 0;
  return (hash & 1) === 1 ? "bold" : "fine";
}

function posterPieces(score: number, style: PosterStyle = "bold"): PosterPieceSpec[] {
  /* Ten sticks, ten points each, from twelve o'clock; only the scored
     ones are drawn, so the missing share is an open gap in the circle
     (user's instruction, 29 Nov 2026, "add more sticks here and show
     incomplete circle"; then "make sticks longer and twice less add space
     in berween": twenty sticks of five points became ten of ten). 62 is
     six sticks.
     bold: anticlockwise ("flip it"), 6.4 wide from radius 11 to 36
     ("dashes 2x thicker"); at radius 11 they stand 6.9 apart, so their
     inner ends keep a gap.
     fine: clockwise, 3.2 wide from radius 8 to 34; 5 apart at radius 8. */
  const sticks = Math.floor(Math.max(0, Math.min(100, score)) / 10);
  const bold = style === "bold";
  return Array.from({ length: sticks }, (_, i) => ({
    tag: "rect",
    props: bold
      ? { x: 46.8, y: 14, width: 6.4, height: 25, transform: `rotate(${-36 * i} 50 50)` }
      : { x: 48.4, y: 16, width: 3.2, height: 26, transform: `rotate(${36 * i} 50 50)` },
  }));
}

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
     Score … and What the score counts (user's instruction, 24 Nov 2026,
     "combine in 3 columns"): it qualifies the score, so it stands with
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
  /* The dial reads the opposite of the score (user's instruction, 29 Nov
     2026, "make the speed opposit of score"): the needle stands at the
     missing points, 100 minus the score, so a good score is a slow dial
     and a poor one runs fast. The figure top left is still the score. */
  const speed = 100 - Math.max(0, Math.min(100, score));
  const dial = dialParts(speed);
  /* Both drawings are kept and one is picked at random when the score
     mounts (user's answer, 29 Nov 2026, "keep both, change on load"): the
     Saab dial or the ten-stick sunburst. Held in state so it does not
     change between renders. */
  const [drawing] = useState<"dial" | "sunburst">(() => (Math.random() < 0.5 ? "dial" : "sunburst"));
  const style = posterStyle(seed);
  const pieces = posterPieces(score, style);
  /* Each tick lights as the needle passes it on the way in. */
  const sweepFor = (v: number) => `${Math.round((v / Math.max(speed, 1)) * 1200)}ms`;
  const openHandChecks = useContext(ScoreHandChecks);
  const handId = inChat ? "a11y-sum-hand-heading-chat" : "a11y-sum-hand-heading";
  /* The sticks are drawn in when the panel comes into view, not on render
     (user's instruction, 29 Nov 2026, "animate this as well"): the score
     often renders below the fold, and the entrance had finished before
     anyone saw it. Without IntersectionObserver it is shown at once. */
  const posterRef = useRef<HTMLDivElement>(null);
  const [posterSeen, setPosterSeen] = useState(false);
  useEffect(() => {
    const el = posterRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setPosterSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setPosterSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const preview = grouped.slice(0, PREVIEW_LIMIT);
  /* The same answer the report-actions panel gets, from the same shared
     helper — computing it twice would be two places to disagree. */
  const countsId = inChat ? "a11y-sum-counts-heading-chat" : "a11y-sum-counts-heading";
  const warningId = inChat ? "a11y-sum-warning-heading-chat" : "a11y-sum-warning-heading";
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
      {/* No "Start here" lead over the score (user's instruction, 29 Nov
          2026, "this is a slop", "this too", then "Delete it"). Do not
          bring it back without the user asking. */}
      {/* Professional mode gets an explicit results header in this slot
          (App.tsx); business mode had none, which left heading navigation
          with no way to jump straight to the score at all. */}
      {/* Kept for heading navigation, not shown (user's instruction, 29 Nov
          2026, "delet", on the large Your score title). */}
      <h2
        className="a11y-section-title a11y-sr-only"
        id="a11y-score-heading"
        data-nav-label={t("Score")}
      >
        {t("Your score")}
      </h2>

      {/* The score, centred throughout (user's instruction, 25 Nov
          2026): the title as a small caption with Copy
          summary as the small pill under it, the C dial on three guide
          lines that run the full width, what the range means under it as
          one line, then each issue set the same way, a
          small caption (criterion, severity, places) over the title. How
          the score works and the warning follow as yellow cards. */}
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
            ref={posterRef}
            className="a11y-sum-poster"
            data-band={drawing}
            data-seen={posterSeen || undefined}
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
            <svg className="a11y-sum-poster-art" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
              {drawing === "dial" ? (
                <>
              {dial.ticks.map((k) => (
                <line
                  key={k.v}
                  className={k.major ? "a11y-sum-saab-tick a11y-sum-saab-tick-major" : "a11y-sum-saab-tick"}
                  x1={k.x1.toFixed(2)}
                  y1={k.y1.toFixed(2)}
                  x2={k.x2.toFixed(2)}
                  y2={k.y2.toFixed(2)}
                  style={{ "--d": sweepFor(k.v) } as CSSProperties}
                />
              ))}
              {dial.figures.map((f) => (
                <text
                  key={f.v}
                  className="a11y-sum-saab-figure"
                  x={f.x.toFixed(2)}
                  y={f.y.toFixed(2)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ "--d": sweepFor(f.v) } as CSSProperties}
                >
                  {f.v}
                </text>
              ))}
              <line
                className="a11y-sum-saab-needle"
                x1={CX}
                y1={CY + 5}
                x2={CX}
                y2={CY - R + 6}
                style={{ "--a": `${angleOf(speed)}deg`, transformOrigin: `${CX}px ${CY}px` } as CSSProperties}
              />
              <circle className="a11y-sum-saab-hub" cx={CX} cy={CY} r={2.4} />
                </>
              ) : (
              <g className="a11y-sum-poster-mark" data-style={style}>
                {pieces.map((p, i) => {
                  const Tag = p.tag;
                  return (
                    <g key={i} className="a11y-sum-poster-piece" style={{ "--i": i } as CSSProperties}>
                      <Tag className="a11y-sum-poster-solid" {...p.props} />
                    </g>
                  );
                })}
              </g>
              )}
            </svg>
            <span className="a11y-sum-poster-head" aria-hidden="true">
              <span className="a11y-sum-poster-title">{t("Your score")}</span>
              <span className="a11y-sum-poster-num">{score}</span>
            </span>
            {drawing === "sunburst" && (
              <span className="a11y-sum-poster-scale" aria-hidden="true">
                ({score}{"\u2014"}100)
              </span>
            )}
          </div>

          {/* What the range means, the line under the number. */}
          <p className="a11y-sum-verdict">{t(scoreSummary(score, seed))}</p>
        </section>

        {preview.length === 0 ? (
          <p className="a11y-score-clean">{t("Nothing here needs a fix.")}</p>
        ) : (
          <section className="a11y-sum-issues" aria-labelledby={issuesId}>
            <h3 className="a11y-sum-label" id={issuesId}>
              {findings.length === 1 ? t("1 issue found") : tf("{count} issues found", { count: findings.length })}
            </h3>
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
                          <span className="a11y-sum-spec-pill">{tf("{count} places", { count: group.length })}</span>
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

        {/* How the score works and the warning are plain text under titles
            (user's instruction, 27 Nov 2026, "this can be plain text with
            titles", on the yellow cards beside the "Can people
            use it?" section): no ground, no corners, no icon. Each title is
            set as a report section's title; the points are prose under it,
            one line apart. Side by side where there is room. The warning
            is a status, so it waits its turn to be read. */}
        <div className="a11y-sum-plains">
          {/* Its words in the serif, the warning's in the sans (user's
              instruction, 29 Nov 2026, "make this text serif and keep
              worning text sans"). */}
          <section className="a11y-sum-plain a11y-sum-counts" aria-labelledby={countsId}>
            <h3 className="a11y-sum-plain-title" id={countsId}>{t("How the score works")}</h3>
            {SCORE_POINTS.map((point) => (
              <p key={point} className="a11y-sum-plain-text">{t(point)}</p>
            ))}
          </section>
          {warning && (
            <section className="a11y-sum-plain" role="status" aria-labelledby={warningId}>
              <h3 className="a11y-sum-plain-title" id={warningId}>{t("Warning")}</h3>
              <p className="a11y-sum-plain-text">{warning.title}</p>
              <p className="a11y-sum-plain-text">{warning.subtitle}</p>
            </section>
          )}
          {openHandChecks && (
            <section className="a11y-sum-plain a11y-sum-hand" aria-labelledby={handId}>
              <h3 className="a11y-sum-plain-title" id={handId}>{t("Checks by hand")}</h3>
              <p className="a11y-sum-plain-text">
                {t("Tests a person makes by hand, written for this page.")}{" "}
                {t("Each one names the elements to test, gives the steps, and says what a pass and a fail look like.")}
              </p>
              <button type="button" className="a11y-btn a11y-chat-handchecks" onClick={openHandChecks}>
                {t("See the checks")}
              </button>
            </section>
          )}
        </div>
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
