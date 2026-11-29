import { useState } from "react";
import type { ManualCheck, ManualCheckTarget, SiteManualCheck } from "../api/scanClient";
import { countTitle, t, tf } from "../lib/strings";
import { getLang } from "../lib/i18n";
import { Icon } from "./Icon";

/**
 * The checks a person makes by hand, written for the page that was scanned.
 *
 * The scan settles what a rule can measure. These are the tests no rule
 * runs: whether a description says what its image shows, whether the focus
 * comes back when a dialog closes. The server writes them from what it saw
 * (backend/src/services/manualChecks/), so a page with a form is told how
 * to test that form and a page with no video is told nothing about captions.
 *
 * Not findings, and not the designer-and-developer list either: those are
 * checks the engine ran and could not settle. Nothing here is counted in
 * the score, and the section says so.
 *
 * Set as the designer-and-developer ledger is (UndecidedChecks): one ruled
 * row for each check, which opens on what the scan saw at the left and the
 * steps at the right. Its classes are that ledger's, so the two lists look
 * and print the same; only the lists inside an opened row are this file's.
 * The check's own sentences come from the server in English. The labels
 * round them are the widget's and are translated.
 */

function criteriaIds(check: ManualCheck): string {
  return check.criteria.map((c) => c.id).join(", ");
}

function criteriaFull(check: ManualCheck): string {
  return check.criteria
    .map((c) => `${c.id} ${c.name} (${c.level}${c.newIn22 ? `, ${t("new in WCAG 2.2")}` : ""})`)
    .join("; ");
}

/* A target's label is written to stand inside a step ("Play the video
   ..."), so it starts small. At the head of a list row it takes a capital. */
function targetText(target: ManualCheckTarget): string {
  const text = [target.label, target.detail].filter(Boolean).join(". ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type PageRow = SiteManualCheck["pages"][number];

/* The list as a file, as the designer-and-developer list has: a tester
   works through it in a spreadsheet and writes the result beside each row.
   One row for each check, or for each check on each page of a site. The
   leading BOM is for Excel, and a cell that starts with =, +, - or @ is
   given an apostrophe so the spreadsheet shows it as text: the selectors
   and labels are the scanned page's own. */
function exportCsv(checks: Array<ManualCheck | SiteManualCheck>, pageUrl?: string) {
  const cell = (s: string) => {
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = [
    [t("No"), t("Check"), "WCAG", t("Page"), t("Where on the page"), t("What you need"), t("Steps"), t("Passes when"), t("Fails when"), t("Result")],
  ];
  const where = (targets: ManualCheckTarget[], count: number) =>
    targets.map((x) => [x.selector, targetText(x)].filter(Boolean).join(" ")).join("\n") +
    (count > targets.length ? `\n${tf("and {count} more on the page", { count: count - targets.length })}` : "");
  checks.forEach((c, i) => {
    const rows: PageRow[] =
      "pages" in c ? c.pages : [{ url: pageUrl ?? "", targets: c.targets, targetCount: c.targetCount }];
    for (const row of rows) {
      lines.push([
        String(i + 1),
        c.title,
        criteriaFull(c),
        row.url,
        where(row.targets, row.targetCount),
        c.needs,
        c.steps.map((s, n) => `${n + 1}. ${s}`).join("\n"),
        c.pass,
        c.fail,
        "",
      ]);
    }
  });
  const csv = "﻿" + lines.map((row) => row.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "checks-by-hand.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function Targets({ targets, count }: { targets: ManualCheckTarget[]; count: number }) {
  if (targets.length === 0) return null;
  return (
    <ul className="a11y-undecided-ask a11y-hand-targets" role="list">
      {targets.map((target) => (
        <li key={target.selector}>
          {targetText(target) && <span>{targetText(target)} </span>}
          <code>{target.selector}</code>
        </li>
      ))}
      {count > targets.length && <li>{tf("and {count} more on the page", { count: count - targets.length })}</li>}
    </ul>
  );
}

export function HandChecks({
  checks,
  pageUrl,
  site = false,
}: {
  checks: Array<ManualCheck | SiteManualCheck>;
  /** The scanned page, for the exported file. */
  pageUrl?: string;
  /** A site audit: each check lists the pages it applies to. */
  site?: boolean;
}) {
  // Folded to the first three on screen, as the designer-and-developer list
  // is. Every row stays in the DOM, so the printed report carries them all.
  const FOLD = 3;
  const [showAll, setShowAll] = useState(false);
  const folded = !showAll && checks.length > FOLD;
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  // French sets a space before the colon.
  const colon = getLang() === "fr" ? " :" : ":";
  const headingId = site ? "a11y-hand-site-heading" : "a11y-hand-heading";
  if (checks.length === 0) return null;
  return (
    <section className="a11y-section" aria-labelledby={headingId}>
      <div className="a11y-section-head">
        <h2 className="a11y-section-title" id={headingId} data-nav-label={t("Checks by hand")}>
          {site
            ? countTitle(checks.length, "There is 1 kind of check to do by hand on this site", "There are {count} kinds of check to do by hand on this site")
            : countTitle(checks.length, "There is 1 check to do by hand on this page", "There are {count} checks to do by hand on this page")}
        </h2>
        {/* A fact the title lacks: where the list comes from and that it
            does not touch the number. */}
        <p className="a11y-section-desc">
          {site
            ? t("Written from what the scan saw on each page. Not findings, and not part of the score.")
            : t("Written from what the scan saw on this page. Not findings, and not part of the score.")}
        </p>
      </div>
      <div className="a11y-undecided-ledger">
        <ol className="a11y-undecided-table" aria-label={t("Checks to do by hand")}>
          {checks.map((c, i) => {
            const isOpen = open.has(c.id);
            const answerId = `${headingId}-answer-${i}`;
            const pages = "pages" in c ? c.pages : null;
            return (
              <li
                key={c.id}
                className={`a11y-undecided-cell${folded && i >= FOLD ? " a11y-undecided-folded" : ""}`}
                data-open={isOpen ? "" : undefined}
              >
                <button
                  type="button"
                  className="a11y-undecided-q"
                  aria-expanded={isOpen}
                  aria-controls={answerId}
                  onClick={() => toggle(c.id)}
                >
                  <Icon name="caret--right" className="a11y-undecided-caret" />
                  <span className="a11y-undecided-facts">
                    <span>{`WCAG${colon} ${criteriaIds(c)}`}</span>
                    {pages ? (
                      <span>{`${t("Pages")}${colon} ${pages.length}`}</span>
                    ) : (
                      c.targetCount > 0 && <span>{`${t("Places")}${colon} ${c.targetCount}`}</span>
                    )}
                  </span>
                  <span className="a11y-undecided-what">{c.title}</span>
                </button>
                <div className="a11y-undecided-answer" id={answerId} hidden={!isOpen}>
                  <p className="a11y-undecided-lede">{c.found}</p>
                  <div className="a11y-undecided-parts">
                    <div className="a11y-undecided-part">
                      <strong className="a11y-undecided-label">{t("Why a person checks this")}</strong>
                      <p className="a11y-undecided-ask">{c.why}</p>
                    </div>
                    <div className="a11y-undecided-part">
                      <strong className="a11y-undecided-label">{t("What you need")}</strong>
                      <p className="a11y-undecided-ask">{c.needs}</p>
                    </div>
                    {pages ? (
                      <div className="a11y-undecided-part">
                        <strong className="a11y-undecided-label">{t("Pages")}</strong>
                        <ul className="a11y-undecided-ask a11y-hand-pages" role="list">
                          {pages.map((p) => (
                            <li key={p.url}>
                              <span className="a11y-hand-page">{p.url}</span>
                              <Targets targets={p.targets} count={p.targetCount} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      c.targets.length > 0 && (
                        <div className="a11y-undecided-part">
                          <strong className="a11y-undecided-label">{t("Where on the page")}</strong>
                          <Targets targets={c.targets} count={c.targetCount} />
                        </div>
                      )
                    )}
                    <div className="a11y-undecided-part">
                      <strong className="a11y-undecided-label">{t("Steps")}</strong>
                      {"writtenFor" in c && pages && pages.length > 1 && (
                        <p className="a11y-undecided-ask">{tf("Written for {url}. Do the same on each page in the list.", { url: c.writtenFor })}</p>
                      )}
                      <ol className="a11y-undecided-ask a11y-hand-steps">
                        {c.steps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    </div>
                    <div className="a11y-undecided-part">
                      <strong className="a11y-undecided-label">{t("Passes when")}</strong>
                      <p className="a11y-undecided-ask">{c.pass}</p>
                    </div>
                    <div className="a11y-undecided-part">
                      <strong className="a11y-undecided-label">{t("Fails when")}</strong>
                      <p className="a11y-undecided-ask">{c.fail}</p>
                    </div>
                    <div className="a11y-undecided-part">
                      <strong className="a11y-undecided-label">WCAG</strong>
                      <p className="a11y-undecided-ask">{criteriaFull(c)}</p>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        {checks.length > FOLD && (
          <button type="button" className="a11y-show-all" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
            {showAll ? t("Show the first 3 only") : tf("Show all {count}", { count: checks.length })}
          </button>
        )}
        <button type="button" className="a11y-undecided-export" onClick={() => exportCsv(checks, pageUrl)}>
          {t("Export the list")} <span aria-hidden="true">{"→"}</span>
        </button>
      </div>
    </section>
  );
}
