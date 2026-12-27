import { useState } from "react";
import { t, tf } from "../lib/strings";
import { WhatsNextPanel } from "./WhatsNextPanel";
import type { Wcag22Readiness as Readiness } from "../api/scanClient";

// The law is going to move, and an owner should see it coming rather than
// discover it. EN 301 549 v3.2.1 adopts WCAG 2.1, which is what the rest of
// this report measures. v4.1.1 adopts WCAG 2.2 and was published on
// 2 September 2026; it binds once the Official Journal cites it, which had
// not happened by 18 December 2026 (the backend's wcag22Readiness.ts keeps
// the dates).
//
// Deliberately its own section, below the conformance checklist and visually
// quieter than it. Nothing here is a requirement today, and folding it into
// the checklist would report a site as failing something it is not yet held
// to — the same overclaim this report refuses everywhere else.

const STATUS_LABEL: Record<Readiness["criteria"][number]["status"], string> = {
  "already-failing": "Would fail today",
  "no-issues-found": "Nothing found",
  "needs-review": "Needs a person",
  "not-measured": "Not measured",
};

/** Why an item needs a person. The server writes it for the page it was
 *  given, and for one item that is wrong of a site: 3.3.8 says the scan saw
 *  one page and the sign-in is probably on another. */
export function whyAPerson(c: Pick<Readiness["criteria"][number], "id" | "whyManual">, site: boolean): string | undefined {
  if (site && c.id === "3.3.8" && c.whyManual) {
    return t("The scan looks at each page on its own. Whether there is another way to sign in is a question about the whole sign-in.");
  }
  return c.whyManual;
}

/** How many findings an item has, in the page's report or over the site. */
export function countSentence(count: number, site: boolean): string {
  if (site) return count === 1 ? t("1 finding on the pages checked") : tf("{count} findings on the pages checked", { count });
  return count === 1 ? t("1 finding in this report") : tf("{count} findings in this report", { count });
}

/** `site` when the readiness is a site audit's: its sentences then speak of
 *  the site and the pages checked, where the page report says "this page". */
export function Wcag22Readiness({ readiness, site = false }: { readiness: Readiness; site?: boolean }) {
  const { total, criteria, parsingNoLongerCounts } = readiness;
  // The backend writes the date in English ("late 2026"). Looked up like the
  // backend's check names: a date with no translation stays as it came.
  const expectedFrom = t(readiness.expectedFrom);
  /* Each item is a caret row like a finding: the question and its call
     on one line, the criterion (number, level, name) and why a person is
     needed inside it. All shut at first. */
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [sectionOpen, setSectionOpen] = useState(false);
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section className="a11y-section a11y-w22" aria-labelledby="a11y-w22-heading">
      {/* The whole section is one caret: the title opens and shuts the
          sentence and the six items, and the when and the fail count stay
          under it shut. Shut at first. */}
      {/* The eyebrow over the title says when, not the standard's name
          again; the side list keeps "WCAG 2.2". */}
      <h2
        className="a11y-section-title a11y-w22-title"
        id="a11y-w22-heading"
        data-nav-label={t("WCAG 2.2")}
        data-eyebrow={tf("Expected {date}", { date: expectedFrom })}
      >
        <button
          type="button"
          className="a11y-w22-head"
          aria-expanded={sectionOpen}
          aria-controls="a11y-w22-desc a11y-w22-body"
          onClick={() => setSectionOpen((v) => !v)}
        >
          {t("Ready for WCAG 2.2?")}
        </button>
      </h2>

      {/* The heading already names the standard, so the line under it
          says only when, and the six items are listed once, in the
          schedule below. */}
      <WhatsNextPanel
        expected={tf("Expected {date}", { date: expectedFrom })}
        /* No "1 would fail today" in the head: the failing row below
           carries that call itself. */
        description={tf(
          "Not required until EN 301 549 v4.1.1 is cited in the Official Journal of the EU.",
          { total }
        )}
        descriptionId="a11y-w22-desc"
        descriptionHidden={!sectionOpen}
      />

      {/* The six items stand open under the sentence: no title and no
          Show details toggle over them, since the sentence names them. */}
      <div className="a11y-w22-panel" id="a11y-w22-body" hidden={!sectionOpen}>
        {/* A list of caret rows, as the findings: the triangle, the
            plain question, the call at the far end; opened, the criterion
            (number, level, official name) and why a person is needed.
            Nothing here is a requirement yet, so the only weight any row
            takes is the red call of an item that would fail today.
            "Level A and AA" in the name is load-bearing: WCAG 2.2 adds nine
            criteria, and six is the count of the A/AA subset shown here. */}
        <ul className="a11y-w22-list" aria-label={tf("The {total} new Level A and AA criteria in WCAG 2.2, checked where software can", { total })}>
          {criteria.map((c) => {
            const fails = c.status === "already-failing";
            const isOpen = open.has(c.id);
            const detailId = `a11y-w22-${c.id.replace(/\./g, "-")}`;
            return (
              <li key={c.id} className="a11y-w22-row" data-fails={fails ? "" : undefined} data-open={isOpen || undefined}>
                <button
                  type="button"
                  className="a11y-w22-toggle"
                  aria-expanded={isOpen}
                  aria-controls={detailId}
                  onClick={() => toggle(c.id)}
                >
                  <span className="a11y-w22-q">{fails ? c.failing : c.plain}</span>
                  <span className="a11y-w22-call">
                    {/* Not measured has no tick and no cross: the check that
                        decides it died on this scan, and a pass would
                        overclaim. */}
                    {c.status === "not-measured" ? (
                      <span className="a11y-next-status" data-call="not-measured" data-status="not-measured">
                        {t(STATUS_LABEL[c.status])}
                      </span>
                    ) : c.status !== "needs-review" ? (
                      <span className="a11y-next-status" data-status={fails ? "failed" : "no-issues-found"}>
                        {t(STATUS_LABEL[c.status])}
                      </span>
                    ) : (
                      <span className="a11y-next-status" data-call={c.coverage} data-status="needs-review">
                        {c.coverage === "automated" ? t("Software can check it") : t("Needs a person")}
                      </span>
                    )}
                  </span>
                </button>
                {/* The count rides as a sentence under the question: only a
                    failing item ever has one. */}
                {c.findingCount > 0 && (
                  <span className="a11y-w22-count">
                    {countSentence(c.findingCount, site)}
                  </span>
                )}
                <div id={detailId} className="a11y-w22-detail" hidden={!isOpen}>
                  <p className="a11y-w22-detail-ref">
                    <span className="a11y-w22-id">{c.id}</span>
                    {" — "}
                    <span className="a11y-w22-level">{t("Level")} {c.level}</span>
                    {" — "}
                    <span className="a11y-w22-name">{c.name}</span>
                  </p>
                  {c.whyManual && <p className="a11y-w22-why">{whyAPerson(c, site)}</p>}
                </div>
              </li>
            );
          })}
        </ul>

        {parsingNoLongerCounts && (
          <p className="a11y-notice">
            {site
              ? t("WCAG 2.2 drops 4.1.1 Parsing, so this site's 4.1.1 failure will no longer count against it.")
              : t("WCAG 2.2 drops 4.1.1 Parsing, so this page's 4.1.1 failure will no longer count against it.")}
          </p>
        )}
      </div>
    </section>
  );
}
