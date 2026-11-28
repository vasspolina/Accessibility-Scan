import { useState } from "react";
import { splitLead, undecidedExplanation } from "../lib/wcagPlain";
import { countTitle, t, tf } from "../lib/strings";
import { getLang } from "../lib/i18n";
import { fixKindForRule } from "../lib/testMethod";
import { DataTable } from "./DataTable";
import { Icon } from "./Icon";
import { learnMoreClick, useReportView } from "./ReportViewContext";

/* The design's "Export the list" made real. A CSV, because this section is
   the one the owner hands to someone else: it opens in whatever spreadsheet
   the designer or developer already lives in, one row per check, and the
   columns are the ledger's own. The leading BOM is for Excel, which
   otherwise reads UTF-8 as Latin-1 and mangles the em dashes. */
function exportCsv(rows: Array<{ ruleId: string; count: number; help: string }>) {
  const cell = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const lines = [[t("No"), t("What the checker saw"), t("What to ask for"), t("Call"), t("Places")]];
  rows.forEach((r, i) => {
    const e = undecidedExplanation(r.ruleId);
    const fix = fixKindForRule(r.ruleId);
    lines.push([String(i + 1), e ? e.what : r.help, e ? e.ask : "", t(fix.label), String(r.count)]);
  });
  const csv = "﻿" + lines.map((row) => row.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "for-your-designer-and-developer.csv";
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * What the engine checked and could not settle.
 *
 * Kept out of the findings list on purpose. A finding is a fault this report
 * is willing to state; these are the cases the engine refuses to state, which
 * is precisely how its other answers stay trustworthy. Mixing them in would
 * import the false positives that discipline exists to prevent, and inflate a
 * count the score is built from.
 *
 * Leaving them out entirely was worse. A page with ninety-five undecided
 * contrast pairs looked exactly like a page with none.
 */
export function UndecidedChecks({
  rows,
}: {
  rows: Array<{ ruleId: string; count: number; help: string; helpUrl?: string }>;
}) {
  // Folded to the first three on screen: this section was 55 % of the
  // report's words, aimed at the reader's designer rather than the reader.
  // Every row stays in the DOM so the printed report and the export carry
  // all of them; the fold is a screen-only class, never a conditional.
  const FOLD = 3;
  const { ask } = useReportView();
  const [showAll, setShowAll] = useState(false);
  const folded = !showAll && rows.length > FOLD;
  // Which answers are open. Independent per row, as the findings table's
  // rows are: two answers read side by side is the reader's call.
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  // French sets a space before the colon.
  const colon = getLang() === "fr" ? " :" : ":";
  // One sentence, translated whole: the visible words come before the
  // arrow, and the rest is said only to a screen reader.
  const [learnMore, learnMoreRest] = t("Learn more {arrow} about this check").split("{arrow}");
  return (
    <section className="a11y-section" aria-labelledby="a11y-undecided-heading">
      {/* The head is wrapped, and that wrapper is load-bearing. The section is
          a two-column grid, and grid rows are shared between columns: with the
          title and these paragraphs as loose siblings, one tall item in the
          content column made row 1 tall and pushed the paragraphs below it —
          measured at 2,200px below their own heading. A wrapper makes the head
          a single grid item, so the two columns flow independently. */}
      <div className="a11y-section-head">
      {/* h2: this is a top-level section of the report, same as its siblings. */}
      <h2 className="a11y-section-title" id="a11y-undecided-heading" data-nav-label={t("Designer and developer")}>
        {countTitle(rows.length, "Your designer and developer have 1 check to make", "Your designer and developer have {count} checks to make")}
      </h2>
      {/* No line under the title: "The scan couldn't decide these." was
          deleted as over-explaining (user's word, 28 Nov 2026), and the
          title is in title case at the user's word the same day. */}
      </div>
      {rows.length > 0 && (
        /* A list, not a table. It was a one-column DataTable, which meant
           the cards it renders as could only be laid out side by side by
           giving table elements a grid display. And that quietly took the
           table role out of the accessibility tree. A <ul> is what this
           always was: a set of notes in no particular relation to each
           other. Now the semantics and the layout agree instead of one
           being undone by the other. */
        /* The design's ledger: numbered rows under NO / WHAT THE CHECKER SAW /
           WHAT TO ASK FOR / CALL. An <ol>, because the design numbers the
           rows and an order implies an <ol>. The numbers are drawn by us so
           the column header can sit over them, but the semantics agree. The
           header strip is aria-hidden: a list has no real columns, and each
           cell carries its own label for a listener. */
        /* A list of questions (user's instruction, 24 Nov 2026, "apply this
           design to other elements", after the findings list): each check is
           one line, the solid triangle, its number and what the checker saw,
           with the fix kind at the far end as a coloured word. Pressing it
           opens the answer under it in the round bubble: places as a
           "Key: value" mono line, what to ask for, and Learn more. The NO /
           WHAT THE CHECKER SAW / WHAT TO ASK FOR / CALL strip is gone with
           the columns it headed. The answer is always in the DOM, hidden
           when shut, so the printed report shows every one (the print rule
           undoes [hidden]) and the button's aria-controls always points at
           something real. */
        <div className="a11y-undecided-ledger">
          <ol className="a11y-undecided-table" aria-label={t("What the checker couldn't decide")}>
            {rows.map((r, i) => {
              const e = undecidedExplanation(r.ruleId);
              const fix = fixKindForRule(r.ruleId);
              const most =
                rows.length > 1 && r.count === Math.max(...rows.map((x) => x.count)) && r.count > 1;
              // The same guidance printed under every item of a kind was
              // the report's largest source of repeated sentences. Said once,
              // then pointed at.
              const { lead, rest } = splitLead(e ? e.what : r.help);
              const isOpen = open.has(r.ruleId);
              const answerId = `a11y-undecided-answer-${i}`;
              return (
                <li
                  key={r.ruleId}
                  className={`a11y-undecided-cell${folded && i >= FOLD ? " a11y-undecided-folded" : ""}`}
                  data-open={isOpen ? "" : undefined}
                >
                  <button
                    type="button"
                    className="a11y-undecided-q"
                    aria-expanded={isOpen}
                    aria-controls={answerId}
                    onClick={() => toggle(r.ruleId)}
                  >
                    <Icon name="caret--right" className="a11y-undecided-caret" />
                    {/* The places, over the title while the row is open, as
                        an opened finding's facts stand over its title
                        (user's instruction, 28 Nov 2026, "type set this like
                        these"). */}
                    <span className="a11y-undecided-facts">
                      <span>{`${t("Places")}${colon} ${r.count}`}</span>
                      {most && <span>{t("Most places")}</span>}
                    </span>
                    <span className="a11y-undecided-what">{lead}</span>
                    <span className={`a11y-undecided-kind a11y-kind-${fix.key}`}>{t(fix.label)}</span>
                  </button>
                  <div className="a11y-undecided-answer" id={answerId} hidden={!isOpen}>
                    {/* An info block, as the opened finding: the rest of
                        what the checker saw is the lede at the left, what to
                        ask for a labelled part at the right with Learn more
                        under it. With no lede the part runs the full
                        width. */}
                    {rest && <p className="a11y-undecided-lede">{rest}</p>}
                    <div className="a11y-undecided-parts">
                    {e && (
                      <div className="a11y-undecided-part">
                        <strong className="a11y-undecided-label">
                          {t("What to ask for:").replace(/\s*[:\uFF1A]\s*$/, "")}
                        </strong>
                        {/* Each answer says its own advice: "Same as item 2"
                            pointed at the numbers, which are gone (user's
                            instruction, 25 Nov 2026, "delete numbers"). */}
                        <p className="a11y-undecided-ask">{e.ask}</p>
                      </div>
                    )}
                    {r.helpUrl && (
                      <a
                        /* The black prompt pill of the opened finding's
                           Learn more (user's word, 26 Nov 2026, "this
                           should be button"); it already asks the chat. */
                        className="a11y-learn-more a11y-learn-prompt"
                        href={r.helpUrl}
                        onClick={learnMoreClick(
                          ask,
                          tf("Tell me more about this: {issue}", { issue: e ? e.what : r.help }),
                          r.helpUrl
                        )}
                      >
                        {learnMore}
                        <Icon name="arrow--right" />
                        <span className="a11y-sr-only">{learnMoreRest}</span>
                      </a>
                    )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          {rows.length > FOLD && (
            <button
              type="button"
              className="a11y-show-all"
              aria-expanded={showAll}
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? t("Show the first 3 only") : tf("Show all {count}", { count: rows.length })}
            </button>
          )}
          {/* Below the rows it exports, like the design draws it. The arrow
              is decorative; the words are the name. */}
          <button
            type="button"
            className="a11y-undecided-export"
            onClick={() => exportCsv(rows)}
          >
            {t("Export the list")} <span aria-hidden="true">{"\u2192"}</span>
          </button>
        </div>
      )}
    </section>
  );
}
