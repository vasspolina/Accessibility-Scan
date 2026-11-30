import type { ReactNode } from "react";
import type { ProView } from "./ProSummary";
import { countTitle, t, tf } from "../lib/strings";
import { expandRowOnClick } from "../lib/rowExpand";
import type { AccessibilityFinding, ConformanceSummary } from "../api/scanClient";
import { plainForRule } from "../lib/wcagPlain";
import { enClauseFor } from "../lib/audienceMode";
import { groupFindings } from "./FindingsList";
import { CountPill, FindingDetails } from "./FindingGroup";
import { useReportView } from "./ReportViewContext";
import { SeverityTag } from "./SeverityTag";
import { DataTable } from "./DataTable";
import { TRIAGE_BADGE } from "./FindingGroup";

const severityWord: Record<AccessibilityFinding["severity"], string> = {
  critical: "Fix first",
  serious: "Fix soon",
  moderate: "Fix eventually",
  minor: "Minor polish",
};

/**
 * The composed dashboard for the professional audience:
 * Issues and no-issues-found criteria as tabs, the issues as the
 * dense DataTable with one expandable detail row at a time. Shared
 * components, the report's data and vocabulary — the severity chips keep the
 * report's words, and the second tab is "No issues found", not "Passes":
 * a scan evidences failures, never conformance.
 *
 * Screen-only. Print renders the full plain-language cards instead (see
 * App), because a printed report has to stand alone and the table's
 * expand state cannot be forced open from CSS.
 */
export function ProfessionalTable({
  findings,
  conformance,
  view,
  action,
}: {
  findings: AccessibilityFinding[];
  conformance?: ConformanceSummary;
  /* The one control that stands beside the heading: the findings as a CSV
     (FindingsCsvButton). Passed in because it needs the whole report. */
  action?: ReactNode;
  /* Which region shows — the tabs above (in ProSummary) drive it. */
  view: ProView;
}) {
  const { criterionNames } = useReportView();
  const grouped = groupFindings(findings);

  const criterionLine = (rep: AccessibilityFinding): string => {
    const num = rep.wcagCriterion?.match(/^(\d\.\d+\.\d+)/)?.[1];
    // No WCAG number: leave the cell empty. A bare "." here read as a stray
    // full stop in the Criterion column on every finding that has no rule.
    if (!num) return "";
    const known = criterionNames[num];
    const name = known ? `${num} ${known.name} (${known.level})` : (rep.wcagCriterion ?? num);
    const en = enClauseFor(rep.wcagCriterion, rep.wcagLevel);
    return en ? `${name} — ${en}` : name;
  };

  const rows = grouped.map((group) => {
    const rep = group[0];
    const plain = plainForRule(rep.ruleId);
    const title = plain?.plain ?? rep.title ?? rep.description;
    return {
      id: rep.id,
      cells: [
        // Severity follows the title (user, 30 Nov 2026, "put badges after
        // title") instead of holding its own
        // column — same fix as the business-mode findings table: the
        // badge, the rule-id chip, and the issue text together already
        // ran past a phone's width with Severity as a separate column,
        // forcing horizontal scroll before a reader reached the row.
        <span key="title" className="a11y-pro-title-cell" data-finding={rep.id}>
          <span>
            {title}{" "}
            <SeverityTag severity={rep.severity} label={severityWord[rep.severity]} />
            {rep.ruleId && (
              <>
                {" "}
                <code className="a11y-rule-chip">{rep.ruleId}</code>
              </>
            )}
            {rep.triage && rep.triage.state !== "open" && (
              <>
                {" "}
                <span className={`a11y-method-badge a11y-triage-badge a11y-triage-${rep.triage.state}`}>
                  {t(TRIAGE_BADGE[rep.triage.state])}
                </span>
              </>
            )}
          </span>
          {/* The criterion and the count under the title on a narrow table,
              where their columns are hidden (user's instruction, 24 Nov
              2026, "optimise properly for mobile": at 320px both columns
              broke every word letter by letter). Hidden while the columns
              show, so nothing is said twice. */}
          <span className="a11y-pro-fold">
            {criterionLine(rep) && <span className="a11y-pro-fold-line">{criterionLine(rep)}</span>}
            <span className="a11y-pro-fold-line">
              {group.length === 1 ? t("1 place") : tf("{count} places", { count: group.length })}
            </span>
          </span>
        </span>,
        criterionLine(rep),
        <CountPill key="n" count={group.length} />,
      ],
      /* The same panel the business table opens, which is the one the
         design draws. Labelled sections, the steps as a list, the
         affected elements named.

         This used to be a second, hand-written panel: criterion, the raw
         description, Fix, Selector, snippet, link. Every one of those is
         already in FindingDetails, and its professional block puts WCAG,
         the selector and the snippet open on the card rather than in the
         drawer. So nothing a professional reader had is lost, and what
         they were missing arrives: why it matters, what the research
         says, what to do, and which elements.

         The duplicate was also why this dropdown had none of the report's
         typography. It was not styled badly; it was different markup that
         no rule targeted. Deleting it is the fix, not restyling it.

         Criterion stays reachable at narrow widths, which was the old
         panel's stated reason for repeating it. The professional block's
         WCAG line carries the number, the name and the level. */
      expand: <FindingDetails findings={group} />,
    };
  });

  const clean = (conformance?.criteria ?? []).filter((c) => c.status === "no-issues-found");

  const issuesTable =
    rows.length === 0 ? (
      <p className="a11y-empty">{t("Nothing found here.")}</p>
    ) : (
      <DataTable
        /* The width rule: columns size to their content and only need
           the 16px spacing between them. Instances shrinks to fit (1% +
           nowrap in the stylesheet), the issue statement takes the room
           that remains — it is the row's point, and now carries Severity
           folded above it rather than in a column of its own — and the
           criterion holds a fixed 24% metadata share — measured so the
           issue column stays the widest text column at every panel width. */
        caption="Findings, most severe first"
        headers={[
          { key: "issue", label: "Issue" },
          { key: "criterion", label: "Criterion" },
          { key: "count", label: "Instances", align: "right" },
        ]}
        rows={rows}
      />
    );

  const cleanList =
    clean.length === 0 ? (
      <p className="a11y-empty">{t("Every checked criterion has at least one finding or open question.")}</p>
    ) : (
      <ul className="a11y-clean-list">
        {clean.map((c) => (
          <li key={c.id}>
            {c.id} {c.name} <span className="a11y-clean-level">({c.level})</span>
          </li>
        ))}
      </ul>
    );

  return (
    <section
      id="a11y-pro-findings"
      className="a11y-section a11y-pro-table"
      /* Focusable so the score card's "See the N findings" can land here —
         scrolling without moving focus leaves the next Tab back at the top. */
      tabIndex={-1}
      aria-labelledby="a11y-pro-findings-heading"
      data-nav-label={t("Findings")}
      onClick={expandRowOnClick}
    >
      {/* Its own heading: without one, heading navigation skipped the
          table and the rail listed the section as nameless. */}
      <div className="a11y-findings-head">
        <h2 className="a11y-section-title" id="a11y-pro-findings-heading">
          {countTitle(grouped.length, "The scan found 1 issue", "The scan found {count} issues")}
        </h2>
        {action}
      </div>
      {view === "issues" ? issuesTable : cleanList}
    </section>
  );
}
