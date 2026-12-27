import type { SiteAudit } from "../api/scanClient";
import { countTitle, t, tf } from "../lib/strings";
import { ConformanceView } from "./ConformanceView";
import { plainForRule } from "../lib/wcagPlain";
import { getLang } from "../lib/i18n";
import { useReportView } from "./ReportViewContext";
import { SeverityTag } from "./SeverityTag";
import { Tag } from "./Tag";
import { DataTable } from "./DataTable";
import { failureText } from "../lib/failureText";
import { HandChecks } from "./HandChecks";
import { UndecidedChecks } from "./UndecidedChecks";
import { Wcag22Readiness } from "./Wcag22Readiness";
import { siteDocumentRows } from "../lib/siteDocuments";

const severityLabel = {
  critical: "Fix first",
  serious: "Fix soon",
  moderate: "Fix eventually",
  minor: "Minor polish",
} as const;

// The site-level view. Its whole reason to exist is the distinction a
// single-page scan can't draw: problems in the template, which one fix
// resolves everywhere, versus problems on individual pages. So the site-wide
// list leads, and the per-page scores follow.

// The opening count, one whole sentence per case: German and the rest agree
// the verb with both numbers, so neither "page(s)" nor the clause about
// unreachable pages can be bolted on afterwards.
function checkedSentence(scanned: number, failed: number): string {
  const values = { count: scanned, failed };
  if (failed === 0) {
    return scanned === 1 ? t("1 page checked.") : tf("{count} pages checked.", values);
  }
  if (failed === 1) {
    return scanned === 1
      ? t("1 page checked, 1 couldn't be reached.")
      : tf("{count} pages checked, 1 couldn't be reached.", values);
  }
  return scanned === 1
    ? tf("1 page checked, {failed} couldn't be reached.", values)
    : tf("{count} pages checked, {failed} couldn't be reached.", values);
}

export function SiteAuditView({ audit }: { audit: SiteAudit }) {
  const worst = audit.worstPage;
  const { professional } = useReportView();
  const documentRows = siteDocumentRows(audit.documents);

  return (
    <div className="a11y-report">
      <section className="a11y-section a11y-audit-head" aria-labelledby="a11y-audit-head-heading">
        <h2 className="a11y-section-title" id="a11y-audit-head-heading" data-nav-label={t("Site audit")}>{t("Site audit")}</h2>
        <p className="a11y-section-desc">
          {checkedSentence(audit.pagesScanned, audit.pagesFailed)}{" "}
          {t("Contact, booking and shop pages are checked before blog posts.")}
        </p>

        <div className="a11y-conf-tiles">
          <div className="a11y-conf-tile">
            <span className="a11y-conf-num">{audit.averageScore}</span>
            <span className="a11y-conf-cap">
              {t("Average score")}
              <em>
                {audit.pagesScanned === 1
                  ? t("across 1 page")
                  : tf("across {count} pages", { count: audit.pagesScanned })}
              </em>
            </span>
          </div>
          <div className="a11y-conf-tile a11y-conf-tile-fail">
            <span className="a11y-conf-num">{audit.siteWide.length}</span>
            <span className="a11y-conf-cap">
              {t("Site-wide issues")}<em>{t("found on every page checked")}</em>
            </span>
          </div>
          {worst && (
            <div className="a11y-conf-tile">
              <span className="a11y-conf-num">{worst.score}</span>
              <span className="a11y-conf-cap">
                {t("Worst page")}<em>{worst.label}</em>
              </span>
            </div>
          )}
        </div>
      </section>

      {(audit.consistency ?? []).length > 0 && (
        <section className="a11y-section" aria-labelledby="a11y-audit-consistency-heading">
          <h2
            className="a11y-section-title"
            id="a11y-audit-consistency-heading"
            data-nav-label={t("Menus and labels across pages")}
          >
            {countTitle((audit.consistency ?? []).length, "1 menu or label changes from page to page", "{count} menus or labels change from page to page")}
          </h2>
          <ul className="a11y-audit-list">
            {(audit.consistency ?? []).map((issue) => {
              // The backend writes these in English, naming the pages and
              // links involved. In another language the rule's own entry
              // says it instead, counted from the number the backend sends;
              // English keeps the backend's more specific wording.
              const plain = getLang() !== "en" ? plainForRule(issue.ruleId) : undefined;
              const title = plain?.plain ?? issue.title;
              const what = plain?.found ? plain.found(issue.count ?? 1) : issue.description;
              return (
              <li key={issue.ruleId} className="a11y-audit-row">
                <span className="a11y-audit-body">
                  <strong>
                    {title}
                    {professional && (
                      <>
                        {" "}
                        <code className="a11y-rule-chip">{issue.criterion}</code>
                      </>
                    )}
                  </strong>
                  <span className="a11y-conf-plain">{what}</span>
                </span>
                <span className="a11y-audit-count">
                  {issue.pages.length}
                  <em>{t("pages")}</em>
                </span>
              </li>
              );
            })}
          </ul>
        </section>
      )}

      {audit.siteWide.length > 0 && (
        <section className="a11y-section a11y-section-concern" aria-labelledby="a11y-audit-siteWide-heading">
          <h2 className="a11y-section-title" id="a11y-audit-siteWide-heading" data-nav-label={t("Problems on every page")}>
            {countTitle(audit.siteWide.length, "1 problem is on every page", "{count} problems are on every page")}
          </h2>
          <ul className="a11y-audit-list">
            {audit.siteWide.map((issue) => {
              const plain = plainForRule(issue.ruleId);
              return (
                <li key={issue.ruleId} className={`a11y-audit-row a11y-severity-${issue.severity}`}>
                  <SeverityTag severity={issue.severity} label={t(severityLabel[issue.severity])} />
                  <span className="a11y-audit-body">
                    <strong>
                      {plain?.plain ?? issue.title}
                      {professional && (
                        <>
                          {" "}
                          <code className="a11y-rule-chip">{issue.ruleId}</code>
                        </>
                      )}
                    </strong>
                    {plain && <span className="a11y-conf-plain">{plain.impact}</span>}
                  </span>
                  <span className="a11y-audit-count">
                    {/* pageCount is never 1: the backend only calls an issue
                        site-wide once two or more pages were scanned. */}
                    {issue.totalOccurrences}<em>{tf("elements on all {count} pages", { count: issue.pageCount })}</em>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <ConformanceView conformance={audit.conformance} showBfsgNote={!professional} />

      {audit.wcag22 && <Wcag22Readiness readiness={audit.wcag22} site />}

      <section className="a11y-section" aria-labelledby="a11y-audit-pages-heading">
        <h2 className="a11y-section-title" id="a11y-audit-pages-heading" data-nav-label={t("Page by page")}>{t("Page by page")}</h2>
        <p className="a11y-section-desc">
          {t("Scan a page on its own to see where each problem is and how to fix it.")}
        </p>
        {professional ? (
          /* The core.card composition's page table. The status words obey
             the report's honesty line: findings are evidenced failures, so
             "Fails" is earned; their absence is only "No issues found",
             never "Passes". */
          /* Its own class as well as the shared one: this table's columns are
             page/score/issues/status, where the findings tables start with
             an expand arrow, so the position-based rules written for those
             do not describe this one. */
          <div className="a11y-pro-table a11y-pages-table">
            <DataTable
              headers={[
                { key: "page", label: t("Page") },
                { key: "score", label: t("Score"), align: "right" },
                { key: "issues", label: t("Issues"), align: "right" },
                { key: "status", label: t("Status") },
              ]}
              rows={audit.pages.map((page) => ({
                id: page.url,
                cells: [
                  <span key="p">
                    <strong>{page.label}</strong>
                    <span className="a11y-conf-plain">{page.url}</span>
                    {page.error && <span className="a11y-audit-err">{failureText(page.error, page.errorReason)}</span>}
                  </span>,
                  page.error ? t("n/a") : page.score,
                  page.error ? t("n/a") : page.findingCount,
                  <Tag
                    key="s"
                    tone={page.error ? "gray" : page.findingCount > 0 ? "red" : "green"}
                  >
                    {page.error
                      ? t("Unreachable")
                      : page.findingCount > 0
                        ? t("Fails")
                        : t("No issues found")}
                  </Tag>,
                ],
              }))}
            />
          </div>
        ) : (
        <ul className="a11y-audit-list">
          {audit.pages.map((page) => (
            <li key={page.url} className="a11y-audit-row">
              <span className={`a11y-audit-score${page.error ? " a11y-audit-score-err" : ""}`}>
                {page.error ? t("n/a") : page.score}
              </span>
              <span className="a11y-audit-body">
                <strong>{page.label}</strong>
                <span className="a11y-conf-plain">{page.url}</span>
                {page.error && <span className="a11y-audit-err">{failureText(page.error, page.errorReason)}</span>}
              </span>
              {!page.error && (
                <span className="a11y-audit-count">
                  {page.findingCount}
                  <em>{page.findingCount === 1 ? t("finding") : t("findings")}</em>
                </span>
              )}
            </li>
          ))}
        </ul>
        )}
      </section>

      {/* The documents the pages link to: files to hand on, so in the list a
          page report hands to the designer and developer. */}
      {documentRows.length > 0 && <UndecidedChecks rows={documentRows} />}

      {/* After the pages: each kind of check to do by hand, once, with the
          pages it applies to. */}
      {audit.manualChecks && audit.manualChecks.length > 0 && <HandChecks checks={audit.manualChecks} site />}
    </div>
  );
}
