import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { t, tf } from "../lib/strings";
import type { AccessibilityReport } from "../api/scanClient";
import { buildAcrDraft } from "../lib/buildAcrDraft";

// The procurement document, as far as a scan can honestly take it.
//
// The accessibility statement covers the EU obligation. An Accessibility
// Conformance Report is the thing a buyer asks for — usually a public sector
// body, usually before they will sign anything — and completing one by hand is
// mostly the work of finding the failures. Those are already found.
//
// Collapsed by default. Most people scanning their own site have never been
// asked for one, and it should not take space from the report until it is
// wanted.

export function AcrDraft({ report }: { report: AccessibilityReport }) {
  const [open, setOpen] = useState(false);
  const [productName, setProductName] = useState("");
  const [productVersion, setProductVersion] = useState("");
  const [contact, setContact] = useState("");
  const [copied, setCopied] = useState(false);
  // The notes on what the draft is, the draft's own text and its download
  // stay folded until asked for.
  const [more, setMore] = useState(false);
  const panelId = useId();
  const moreId = useId();
  const firstField = useRef<HTMLInputElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);

  const draft = useMemo(() => {
    if (!report.conformance) return "";
    return buildAcrDraft({
      productName,
      productVersion,
      contact,
      siteUrl: report.url,
      date: new Date(report.scannedAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
      conformance: report.conformance,
      findings: report.findings,
      // The human half. Without these every non-failing row's Conformance
      // Level stays blank, because a scan can never justify "Supports".
      verdicts: report.verdicts,
    });
  }, [report, productName, productVersion, contact]);

  if (!report.conformance) return null;

  // One sentence around the evidenced-row count, split on its placeholder so
  // the count keeps its own styling.
  const [rowsBefore, rowsAfter] = tf("{failed} of {total}; the rest need a person", {
    total: report.conformance.total,
  }).split("{failed}");

  // The draft as a file to send on. Markdown, because the draft is written
  // in it: its tables open as tables in most editors and convert to Word.
  function download() {
    const host = (() => {
      try {
        return new URL(report.url).hostname.replace(/^www\./, "");
      } catch {
        return "site";
      }
    })();
    const url = URL.createObjectURL(new Blob([draft], { type: "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `conformance-report-${host}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked — the text is on screen to copy by hand.
    }
  }

  return (
    <section className="a11y-section a11y-acr" aria-labelledby="a11y-acr-heading">
      {/* The accordion row and the lead are the section head, wrapped so the
          two-column grid treats them as one item. Grid rows are shared between
          columns, so loose head siblings get pushed below a tall content item
          — 2,200px, in the section where that was measured. */}
      <div className="a11y-section-head">
      <div className="a11y-accordion-row">
        <h2 className="a11y-section-title a11y-accordion-title" id="a11y-acr-heading" data-nav-label={t("Conformance report")}>
          <button
            type="button"
            className="a11y-accordion-head"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((v) => !v)}
          >
            {/* A solid triangle at the start of the line, pointing right
                shut and down open (user's instruction, 22 Nov 2026), in place of the chevron in a
                round at the far end. Drawn, so it fills with currentColor
                in forced colours too. */}
            <svg className="a11y-acr-caret" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
              <path d="M2.5 1 11 6 2.5 11z" fill="currentColor" />
            </svg>
            <span>
              {t("Conformance report for buyers")}{" "}
              <span className="a11y-section-count">{t("VPAT 2.5, draft")}</span>
            </span>
          </button>
        </h2>
      </div>

      <p className="a11y-section-desc">
        {t("Public sector buyers and some large companies ask for this report before they sign a contract.")}
      </p>
      {/* The way in that reads as one (user's instruction, 17 Nov 2026). The
          title above was the only toggle, and nothing about it said it would
          make anything. Opens the draft and puts the cursor in its first
          field, the one thing the reader has to type. Gone once open: the
          title still closes it. */}
      {!open && (
        <button
          type="button"
          className="a11y-btn a11y-btn-primary a11y-acr-make"
          aria-controls={panelId}
          onClick={() => {
            setOpen(true);
            requestAnimationFrame(() => firstField.current?.focus());
          }}
        >
          {t("Make a conformance report")}
        </button>
      )}
      </div>

      {/* Hidden rather than unrendered, so aria-controls always points at a
          real element. */}
      <div id={panelId} hidden={!open}>
          {/* One panel, as the accessibility statement's form (user's
              instruction, 25 Nov 2026, "design this like the other forms"):
              the title, the three fields on top and the facts they feed
              under a rule, so what you type and where it lands read as one
              thing. No submit: the facts and the draft follow the fields as
              they are typed. */}
          {/* No "Tell us about the product": the panel is the Settings
              rows, as the statement's (user's instruction, 29 Nov 2026). */}
          <div className="a11y-stmt-form">
          <div className="a11y-stmt-fields">
            <label className="a11y-stmt-field">
              {t("Product name")}
              <input
                ref={firstField}
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Acme Shop"
              />
            </label>
            <label className="a11y-stmt-field">
              {t("Version")}
              <input
                type="text"
                value={productVersion}
                onChange={(e) => setProductVersion(e.target.value)}
                placeholder="2026.1"
              />
            </label>
            <label className="a11y-stmt-field">
              {t("Contact for accessibility questions")}
              <input
                type="email"
                autoComplete="email"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="access@example.com"
              />
            </label>
          </div>

          {/* What the draft declares, in the same spec-sheet shape the
              accessibility statement uses — the two documents are read by
              the same person for the same reason. */}
          <dl className="a11y-spec-grid" aria-label={t("What this draft declares")}>
            <div className="a11y-spec-card a11y-spec-card-lead">
              <dt className="a11y-spec-label">{t("Product")}</dt>
              <dd className="a11y-spec-value">{productName.trim() || t("[Your product]")}</dd>
            </div>
            <div className="a11y-spec-card">
              <dt className="a11y-spec-label">{t("Version")}</dt>
              <dd className="a11y-spec-value">{productVersion.trim() || t("[Version]")}</dd>
            </div>
            <div className="a11y-spec-card">
              <dt className="a11y-spec-label">{t("Checked against")}</dt>
              <dd className="a11y-spec-value">
                {report.conformance.standard}
                <span className="a11y-spec-gloss">{t("The standard a buyer will ask you about")}</span>
              </dd>
            </div>
            <div className="a11y-spec-card">
              <dt className="a11y-spec-label">{t("Rows the scan can evidence")}</dt>
              <dd className="a11y-spec-value">
                {rowsBefore}
                {report.conformance.failed}
                <span className="a11y-spec-gloss">{(rowsAfter ?? "").trim()}</span>
              </dd>
            </div>
          </dl>

          {/* The form's actions, one centred row (user's instruction, 29 Nov
              2026): Read more, which reads Close on the widget's yellow while
              the draft is open, then Download the report and Copy the draft.
              Download is here only, not again under the draft. */}
          <div className="a11y-acr-actions">
            <button
              ref={moreButton}
              type="button"
              className="a11y-sr-play a11y-acr-more"
              aria-expanded={more}
              aria-controls={moreId}
              onClick={() => {
                const closing = more;
                setMore(!more);
                // The same button stays on screen; focus is put back on it
                // once the draft is shut, so it is never left in the fold.
                if (closing) moreButton.current?.focus();
              }}
            >
              {more ? t("Close") : t("Read more")}
            </button>
            <button type="button" className="a11y-sr-play a11y-acr-download" onClick={download}>
              {t("Download the report")}
            </button>
            <button type="button" className="a11y-sr-play a11y-acr-copy" onClick={copy}>
              {copied ? t("Copied") : t("Copy the draft")}
            </button>
            {/* The button's own text changing is not reliably announced;
                this mounted status region is. */}
            <span className="a11y-sr-only" role="status">
              {copied ? t("Draft copied to the clipboard.") : ""}
            </span>
          </div>
          </div>

          {/* Hidden rather than unrendered, so aria-controls always points
              at a real element, and a blocked clipboard still leaves the
              text one press away to copy by hand. */}
          <div id={moreId} className="a11y-acr-rest" hidden={!more}>
            {/* Three plain sentences (user's word, 29 Nov 2026, "looks like a
                slop"): what the scan filled in, what is left and the one rule
                for it, and why. The four answers the template allows are
                already in the draft's rows, so they are not listed here. */}
            <div className="a11y-conf-caveat">
              <p>
                {t("The scan fills in the rows where it found failures.")}{" "}
                {t("Fill in the rest yourself, and write “Supports” only for a row a person has checked.")}{" "}
                {t("In a procurement, you answer for every “Supports” in the report.")}
              </p>
            </div>

            {/* The draft set as a document: its Markdown headings, bold,
                lists and tables drawn as such. Copy and Download still give
                the Markdown itself. */}
            <div
              className="a11y-stmt-text a11y-acr-text"
              tabIndex={0}
              role="region"
              aria-label={t("Draft accessibility conformance report")}
            >
              {renderDraft(draft)}
            </div>
          </div>
      </div>
    </section>
  );
}

/** **bold** runs inside a line, as elements, never as HTML. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
    /^\*\*[^*]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part
  );
}

function cells(row: string): string[] {
  return row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

const SPECIAL = /^(#{1,3}\s|\s*\||\s*- )/;

/** The draft's Markdown as a document: # to ### as headings (one level
 *  under the section's own title), - lines as a list, | lines as a table,
 *  the other lines as paragraphs. Only the forms
 *  buildAcrDraft writes. */
export function renderDraft(md: string): ReactNode[] {
  const out: ReactNode[] = [];
  const lines = md.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (!line.trim()) {
      i++;
    } else if (heading) {
      const Tag = (["h3", "h4", "h5"] as const)[heading[1].length - 1];
      out.push(
        <Tag key={i} className="a11y-acr-h">
          {inline(heading[2])}
        </Tag>
      );
      i++;
    } else if (line.trimStart().startsWith("|")) {
      const start = i;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trimStart().startsWith("|")) {
        if (!/^\s*\|?\s*:?-{3,}/.test(lines[i])) rows.push(cells(lines[i]));
        i++;
      }
      const [head = [], ...body] = rows;
      out.push(
        <table key={start} className="a11y-acr-table">
          <thead>
            <tr>
              {head.map((c, j) => (
                <th key={j} scope="col">
                  {inline(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((r, k) => (
              <tr key={k}>
                {r.map((c, j) => (
                  <td key={j}>{inline(c)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    } else if (/^\s*- /.test(line)) {
      const start = i;
      const items: string[] = [];
      while (i < lines.length && /^\s*- /.test(lines[i])) items.push(lines[i++].replace(/^\s*- /, ""));
      out.push(
        <ul key={start} className="a11y-acr-list">
          {items.map((it, j) => (
            <li key={j}>{inline(it)}</li>
          ))}
        </ul>
      );
    } else {
      const start = i;
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() && !SPECIAL.test(lines[i])) para.push(lines[i++]);
      out.push(
        <p key={start}>
          {/* The draft wraps its prose by hand; those lines run on. A line
              that opens on a bold label ("**Report Date:** …") starts its
              own line. */}
          {para.map((l, j) => (
            <span key={j}>
              {j > 0 && (l.startsWith("**") ? <br /> : " ")}
              {inline(l)}
            </span>
          ))}
        </p>
      );
    }
  }
  return out;
}
