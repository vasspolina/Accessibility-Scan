import { Fragment, useState } from "react";
import type { ReactNode } from "react";
import { Icon } from "../Icon";

/**
 * The results table.
 *
 * The most-used component in this package — eight callers — and the one with
 * the most behaviour worth not losing.
 *
 * The CSS relies on this markup: td[colspan] for the open panel,
 * button[aria-expanded] for the toggle, tr:has(button[aria-expanded]) for the
 * card rows. Changing the structure silently unstyles five sections at once.
 *
 * What it owns that the platform does not:
 *
 *   Independent open state per row. An accordion closes the previous row when
 *   a second opens (`setOpen(isOpen ? null : r.id)`); this does not, because
 *   you asked for exactly that and the reason holds — these panels get read
 *   side by side, two findings compared, a fix checked against the one
 *   above. A table that closed the thing you were reading because you opened
 *   the next one took that away. Accordion behaviour is a space-saving
 *   convention, and the space it saves is the reader's to spend.
 *
 *   The toggle's accessible name changes with its state — "Expand details" /
 *   "Collapse details" — so it is never just an arrow to a screen reader.
 *
 *   The leading spacer cell in the header is a <td aria-hidden>, not a <th>.
 *   It labels nothing, and a header cell with no text announces an empty
 *   column header on every row beneath it.
 *
 * No aria-controls, deliberately: this renders the panel row only while
 * open, and aria-controls pointing at an element that does not exist is
 * worse than not having it. Mounting every panel permanently would put the
 * whole report in the DOM at once, a real cost for thirty findings.
 *
 */

export interface TableHeader {
  key: string;
  label: string;
  align?: "left" | "right" | "center";
}

export interface TableRow {
  id: string;
  cells: ReactNode[];
  expand?: ReactNode;
  /** Row state as a NAME, not a colour. Styling lives in the stylesheet;
   *  callers say what a row IS, never what it should look like. */
  state?: "issue" | "current" | "pass";
}

/**
 * The filter pills.
 *
 * aria-pressed rather than a radiogroup: for a strip
 * of toggles where one is on it reads correctly as "pressed". A radiogroup
 * would be defensible too, but it would need arrow-key roving focus to be
 * correct, and half a radiogroup is worse than a row of honest buttons.
 */
function FilterPills({
  filters,
  value,
  onChange,
}: {
  filters: string[];
  value?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <div className="a11y-datatable-filters">
      {filters.map((f) => (
        <button
          key={f}
          type="button"
          className="a11y-datatable-filter"
          aria-pressed={(value ?? filters[0]) === f}
          onClick={() => onChange?.(f)}
        >
          {f}
        </button>
      ))}
    </div>
  );
}

export function DataTable({
  caption,
  headers,
  rows,
  filters,
  filter,
  onFilterChange,
  framed = false,
  schedule = false,
}: {
  caption?: string;
  headers: TableHeader[];
  rows: TableRow[];
  /** Renders a pill row above the table, inside the frame. */
  filters?: string[];
  filter?: string;
  onFilterChange?: (value: string) => void;
  /** The frame without the filters. */
  framed?: boolean;
  /** Rows laid out as a list: a count in the margin, the label, title and
   *  small print stacked beside it. The table is drawn with CSS grid, which
   *  drops its table semantics in some readers, so the roles are stated. */
  schedule?: boolean;
}) {
  const role = (r: string) => (schedule ? { role: r } : {});
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const expandable = rows.some((r) => r.expand);

  const table = (
    <>
      <table className={`a11y-datatable${schedule ? " a11y-datatable-schedule" : ""}`} {...role("table")}>
        {caption ? <caption className="a11y-dt-caption">{caption}</caption> : null}
      <thead {...role("rowgroup")}>
        <tr {...role("row")}>
          {expandable ? <td aria-hidden="true" className="a11y-dt-spacer" {...role("cell")} /> : null}
          {headers.map((h) => (
            <th
              key={h.key}
              scope="col"
              {...role("columnheader")}
              /* The column's own name, so a stylesheet can size one column
                 without having to guess it from alignment. These tables are
                 table-layout: fixed, where the header row decides every
                 column width — so a width meant for a body cell has to be
                 set here or it does nothing. */
              data-col={h.key}
              data-align={h.align || "left"}
            >
              {h.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody {...role("rowgroup")}>
        {rows.map((r) => {
          const isOpen = open.has(r.id);
          /* Row state is a name, never a colour — the stylesheet decides
             what "issue" looks like. It used to be an inline background
             carrying a dead token and a hardcoded #fff1f1 fallback. */
          return (
            <Fragment key={r.id}>
              <tr
                data-row-state={r.state}
                /* An open row's rule moves below what it opens (user's
                   instruction, 18 Nov 2026): the stylesheet reads this. */
                data-open={r.expand && isOpen ? "" : undefined}
                {...role("row")}>
                {expandable ? (
                  <td className="a11y-dt-toggle-cell" {...role("cell")}>
                    {r.expand ? (
                      <button
                        type="button"
                        className="a11y-dt-toggle"
                        aria-expanded={isOpen}
                        aria-label={`${isOpen ? "Collapse" : "Expand"} details`}
                        onClick={() =>
                          setOpen((prev) => {
                            const next = new Set(prev);
                            if (!next.delete(r.id)) next.add(r.id);
                            return next;
                          })
                        }
                      >
                        <Icon name="caret--right" data-open={isOpen} />
                      </button>
                    ) : null}
                  </td>
                ) : null}
                {r.cells.map((cell, i) => (
                  <td
                    key={headers[i].key}
                    /* data-numeric drives the display-numeral treatment in
                       CSS. A right-aligned column in this report is always a
                       count, which is why alignment can imply it. */
                    data-numeric={headers[i].align === "right" ? "true" : undefined}
                    data-col={headers[i].key}
                    data-align={headers[i].align || "left"}
                    {...role("cell")}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
              {r.expand && isOpen ? (
                <tr className="a11y-dt-expand-row" {...role("row")}>
                  {/* A tap anywhere on the open drawer shuts it (user's
                      instruction, 29 Nov 2026, "make this close on tap
                      anywhere"). Not on a control, a picture or code inside
                      it, and not at the end of a drag that selected words.
                      A pointer convenience only: the row's own button is
                      still the control, for keyboards and screen readers. */}
                  <td
                    {...role("cell")}
                    colSpan={headers.length + (expandable ? 1 : 0)}
                    onClick={(e) => {
                      const target = e.target as Element;
                      if (target.closest("a, button, input, select, textarea, label, summary, details[open] > :not(summary), pre, code, img, svg, [role='button'], [tabindex]")) return;
                      const root = e.currentTarget.getRootNode() as Document | ShadowRoot;
                      const picked = ("getSelection" in root ? root.getSelection() : window.getSelection()) ?? window.getSelection();
                      if (picked && !picked.isCollapsed) return;
                      setOpen((prev) => {
                        const next = new Set(prev);
                        next.delete(r.id);
                        return next;
                      });
                    }}
                  >
                    {r.expand}
                  </td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
      </tbody>
      </table>
    </>
  );

  if (!filters && !framed) return table;

  return (
    <div className="a11y-datatable-frame">
      {filters ? (
        <FilterPills filters={filters} value={filter} onChange={onFilterChange} />
      ) : null}
      {table}
    </div>
  );
}
