import { Fragment, useEffect, useRef, useState } from "react";
import { t, tf } from "../lib/strings";
import { getLang, type Lang } from "../lib/i18n";
import { createPortal } from "react-dom";
import { Dialog } from "./Dialog";
import type { StoredScanSummary } from "../api/scanClient";
import { clearHistory, diffScans, historyKey, SCORING_VERSION, scoresComparable, type HistoryEntry } from "../lib/scanHistory";
import { plainForRule } from "../lib/wcagPlain";

// Shows whether the work actually moved anything. A score on its own is a
// verdict. A score with last month's beside it is progress, and progress is
// what gets the next fix done.

// The month is a word, so it follows the report's language. English stays
// en-GB: day before month, house style.
const DATE_LOCALE: Record<Lang, string> = { en: "en-GB", de: "de-DE", es: "es-ES", fr: "fr-FR" };

function formatDate(iso: string): string {
  // European format, house style.
  return new Date(iso).toLocaleDateString(DATE_LOCALE[getLang()], {
    // No year: the runs stand under their year's line, and the year over a
    // date with the year would say it twice.
    day: "numeric",
    month: "short",
  });
}

function ruleLabel(ruleId: string): string {
  return plainForRule(ruleId)?.plain ?? ruleId;
}

/**
 * The runs, newest first, grouped under the year they happened in.
 *
 * Two scans on the same day are common — someone fixes something and runs
 * it again — and a column that says "10 Aug 2026" twice with no other
 * difference is a column the reader has to distrust. The newest carries
 * "just now"; the one below it carries "earlier", which is true of every
 * same-day run and claims no more precision than the date already does.
 */
type Run = { scannedAt: string; score: number; note?: string; times: number };

/* Runs in a row on the same day with the same score and note are one line
   with a count: twenty identical lines would say one thing twenty times. */
function collapseRepeats(entries: { scannedAt: string; score: number; note?: string }[]): Run[] {
  const out: Run[] = [];
  for (const e of entries) {
    const prev = out[out.length - 1];
    if (
      prev &&
      new Date(prev.scannedAt).toDateString() === new Date(e.scannedAt).toDateString() &&
      prev.score === e.score &&
      prev.note === e.note
    ) {
      prev.times += 1;
    } else {
      out.push({ ...e, times: 1 });
    }
  }
  return out;
}

/* A fact reads "Score is up – 46 then, 48 now": what changed, then the
   figures. The first part is the small call-out
   and the rest the large line beside it; the dash stays for a screen
   reader. A line with no dash (or an unforeseen translation) is set whole. */
function Fact({ text }: { text: string }) {
  const m = /^(.+?)\s[–—]\s(.+)$/su.exec(text);
  if (!m) return <span className="a11y-hist-fact-value">{text}</span>;
  return (
    <>
      <span className="a11y-hist-fact-label">{m[1]}</span>
      <span className="a11y-sr-only"> – </span>
      <span className="a11y-hist-fact-value">{m[2]}</span>
    </>
  );
}

function groupByYear(entries: Run[]): { year: string; runs: Run[] }[] {
  const out: { year: string; runs: Run[] }[] = [];
  for (const e of entries) {
    const year = String(new Date(e.scannedAt).getFullYear());
    const last = out[out.length - 1];
    if (last && last.year === year) last.runs.push(e);
    else out.push({ year, runs: [e] });
  }
  return out;
}

/**
 * The account's saved scans of one page, as the entries this section reads.
 *
 * Held to the page here as well as in the request: a server from before the
 * `url` filter answers with every page of the site, and "since last time"
 * would then set /pricing against the home page. The scan just saved is in
 * the answer too, and is not one of its own predecessors.
 */
export function serverHistoryEntries(scans: StoredScanSummary[], url: string, savedAs?: string): HistoryEntry[] {
  const page = historyKey(url);
  return scans
    .filter((s) => s.id !== savedAs && historyKey(s.url) === page)
    .map((s) => ({
      url: s.url,
      scannedAt: s.scannedAt,
      score: s.score,
      critical: s.severity.critical,
      serious: s.severity.serious,
      moderate: s.severity.moderate,
      minor: s.severity.minor,
      conformanceFailed: s.conformanceFailed,
      ruleIds: s.ruleIds,
      scoringVersion: SCORING_VERSION,
    }));
}

export function ScanHistory({
  current,
  previous,
}: {
  current: HistoryEntry;
  previous: HistoryEntry[];
}) {
  const [cleared, setCleared] = useState(false);
  // Deleting history is irreversible and was firing on one click with no
  // way back — the content rule for dialogs is "state consequences
  // plainly", and this is exactly the destructive action it describes.
  // The Dialog gates it now.
  const [confirmOpen, setConfirmOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);

  // The Dialog is a scrim overlay, not a full modal: nothing marks
  // the page behind it inert, so a screen reader can still reach the report
  // underneath and — the finding that caught this — axe reported the
  // background text failing contrast against the scrim it sits behind.
  // Portalling the dialog to the shadow root's top level (rather than
  // leaving it nested inside this section) makes it possible to inert
  // everything else with one line instead of walking every ancestor's
  // siblings, which is what the loop below does while the dialog is open.
  function widgetInnerEl(): HTMLElement | null {
    const root = anchorRef.current?.getRootNode();
    return root instanceof ShadowRoot ? root.querySelector<HTMLElement>(".a11y-widget-inner") : null;
  }

  useEffect(() => {
    const contentEl = widgetInnerEl();
    if (!contentEl) return;
    contentEl.inert = confirmOpen;
    return () => {
      contentEl.inert = false;
    };
  }, [confirmOpen]);

  const root = anchorRef.current?.getRootNode();
  const portalTarget =
    root instanceof ShadowRoot ? root.querySelector<HTMLElement>(".a11y-dialog-root") : null;

  if (previous.length === 0) return null;

  const sameDayAsCurrent = (iso: string) =>
    new Date(iso).toDateString() === new Date(current.scannedAt).toDateString();
  const runsByYear = groupByYear(
    collapseRepeats([
      { scannedAt: current.scannedAt, score: current.score, note: t("just now") },
      ...previous.map((e) => ({
        scannedAt: e.scannedAt,
        score: e.score,
        note: sameDayAsCurrent(e.scannedAt) ? t("earlier") : undefined,
      })),
    ])
  );

  // The section doesn't vanish under the person who just pressed Delete —
  // that would drop keyboard focus to <body> and say nothing to a screen
  // reader. A confirmation stays where the section was.
  if (cleared) {
    return (
      <section className="a11y-section a11y-hist" aria-labelledby="a11y-hist-heading">
        <h2 className="a11y-section-title" id="a11y-hist-heading" data-nav-label={t("Previous scans")}>{t("Previous scans")}</h2>
        <p className="a11y-section-desc" role="status" tabIndex={-1} ref={(el) => el?.focus()}>
          {t("Scan history deleted from this browser.")}
        </p>
      </section>
    );
  }

  const last = previous[0];
  const diff = diffScans(last, current);
  const up = diff.scoreChange > 0;
  const flat = diff.scoreChange === 0;
  // Two scores are only comparable if they were counted the same way. When
  // what counts has changed under a site, the difference between the numbers
  // is our doing rather than theirs, and calling it "score is down" would name
  // a regression that never happened. The rule ids are unaffected, so the two
  // tiles beside this one stay exactly as true as they were.
  const comparable = scoresComparable(last, current);

  return (
    <section className="a11y-section a11y-hist" aria-labelledby="a11y-hist-heading">
      {/* The design titles the whole panel and moves "Since last time" down
          to be one of three pill heads inside it. The heading keeps the
          word "scans" — CSS uppercases it, so the accessible name stays
          sentence case, and a landmark called only "Previous" says less
          than it should. */}
      <h2 className="a11y-section-title a11y-hist-title" id="a11y-hist-heading" data-nav-label={t("Previous scans")}>
        {t("Previous scans")}
      </h2>

      <div className="a11y-hist-cols">
        <div className="a11y-hist-col">
          {/* Grouped by year, because a bare column of dates makes the
              reader parse four digits on every line to find the boundary.
              The year is a real <li> rather than a heading between lists:
              one list of runs is one list, and splitting it per year would
              tell a screen reader "list of 4" then "list of 3" for what is
              one sequence. */}
          <ul className="a11y-hist-runs">
            {runsByYear.map(({ year, runs }) => (
              <Fragment key={year}>
                <li className="a11y-hist-year">{year}</li>
                {/* The date and the note are small call-outs either
                    side of the score. The dash and
                    the comma that join them in a sentence are kept for a
                    screen reader and clipped for the eye. */}
                {runs.map((e) => (
                  <li key={e.scannedAt} className="a11y-hist-run">
                    <span className="a11y-hist-date">{formatDate(e.scannedAt)}</span>
                    <span className="a11y-sr-only"> &mdash; </span>
                    <span className="a11y-hist-score">{e.score} / 100</span>
                    {e.times > 1 ? <span className="a11y-hist-times"> {e.times}×</span> : null}
                    {e.note ? <em className="a11y-hist-note"><span className="a11y-sr-only">, </span>{e.note}</em> : null}
                  </li>
                ))}
              </Fragment>
            ))}
          </ul>
        </div>

        <div className="a11y-hist-col">
          <div className="a11y-hist-card">
          <h3 className="a11y-hist-head">{t("Compared with your last scan")}</h3>
          {/* The three numbers used to be stat tiles. As lines they read as
              the sentences they always were, and the score line can say
              "not comparable" without a tile having to show a number it
              does not believe. */}
          <ul className="a11y-hist-facts">
            <li className="a11y-hist-fact">
              <Fact text={comparable
                ? tf(
                    flat
                      ? "Score unchanged – {now} both times"
                      : up
                        ? "Score is up – {then} then, {now} now"
                        : "Score is down – {then} then, {now} now",
                    { then: last.score, now: current.score }
                  )
                : t(
                    "Not comparable – the score counts more checks now than at your last scan."
                  )} />
            </li>
            <li className="a11y-hist-fact">
              <Fact text={diff.fixed.length === 0
                ? t("Problems fixed – none")
                : tf("Problems fixed – {rules}", { rules: diff.fixed.map(ruleLabel).join(", ") })} />
            </li>
            {/* "none weren't there before" is a double negative, and the
                design's own copy has it. Said the way round it means. */}
            <li className="a11y-hist-fact">
              <Fact text={diff.appeared.length === 0
                ? t("New problems – none")
                : tf("New problems – {rules}", { rules: diff.appeared.map(ruleLabel).join(", ") })} />
            </li>
          </ul>
          </div>

          {/* A card of its own, like the one above: the promise as a
              sentence, and the control that undoes it inside the same
              card, under the words that promise it. */}
          <div className="a11y-hist-card">
          <p className="a11y-hist-promise">{t("Kept in this browser only.")}</p>
          {/* The design writes "Delete this history at any time" as a line
              of prose. It is the one genuinely destructive action here, so
              it stays a real control with its confirmation, sitting under
              the sentence that promises it. */}
          <button
            ref={anchorRef}
            type="button"
            className="a11y-show-all a11y-danger-btn"
            onClick={() => setConfirmOpen(true)}
          >
            {t("Delete this history")}
          </button>
          </div>
        </div>
      </div>

      {portalTarget &&
        createPortal(
          <Dialog
            open={confirmOpen}
            title={t("Delete this history?")}
            primaryLabel={t("Delete")}
            danger
            secondaryLabel={t("Cancel")}
            onClose={() => {
              setConfirmOpen(false);
              // The effect above only clears .inert once it re-runs after
              // this render commits — which hasn't happened yet at this
              // point in the same click. An inert subtree can't take focus,
              // so anchorRef.current.focus() would silently do nothing
              // without clearing it here first.
              const contentEl = widgetInnerEl();
              if (contentEl) contentEl.inert = false;
              anchorRef.current?.focus();
            }}
            onPrimary={() => {
              clearHistory();
              setCleared(true);
              setConfirmOpen(false);
            }}
          >
            {t(
              "You can’t undo this. Every past scan of this page will be gone."
            )}
          </Dialog>,
          portalTarget
        )}
    </section>
  );
}
