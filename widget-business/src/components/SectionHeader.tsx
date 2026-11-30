import { t } from "../lib/strings";
import type { ReactNode } from "react";

/**
 * The section anatomy every composed screen shares (Perceivable,
 * TrustIssues and DesignNotes follow the same shape):
 *
 *   Title <qualifier>            [status chip] [action]
 *   ───────────────────────────────────────────────────
 *
 * No eyebrow above the title: it
 * named the category the title already says (removed 5 Nov 2026).
 */
export function SectionHeader({
  title,
  qualifier,
  count,
  chip,
  action,
  id,
  navLabel,
  description,
}: {
  title: ReactNode;
  /** Secondary, weight 400, inline after the title — "16 announcements". */
  qualifier?: ReactNode;
  /** A count, set as a raised round after the title (no brackets). */
  count?: number;
  /** A `<StatusChip>`, right-aligned with the action. */
  chip?: ReactNode;
  action?: ReactNode;
  id?: string;
  /** Short label for the app-shell sidebar, when this heading is one of its
      jump targets. `title` is often a full sentence with a live count baked
      in ("Issues that could turn away users (2)") — the nav wants the
      plain, stable name instead. */
  navLabel?: string;
  /** The grey line under the title, kept inside the header so it stands
      under the title in the ledger's label column (user's instruction,
      30 Nov 2026, "put grey text underneath title"). */
  description?: ReactNode;
}) {
  return (
    <div className="a11y-section-head">
      <div className="a11y-section-head-text">
        {/* Translated here rather than at each call site: every section that
            uses this header gets its language for free, and the heading and
            its rail label resolve through the same dictionary, so the two
            can never end up in different languages. `title` may be JSX —
            only a plain string can be looked up. */}
        <h2 className="a11y-section-title" id={id} data-nav-label={navLabel ? t(navLabel) : undefined}>
          {typeof title === "string" ? t(title) : title}
          {qualifier && <span className="a11y-section-count"> {qualifier}</span>}
          {count !== undefined && <>{" "}<span className="a11y-section-count a11y-count-dot">{count}</span></>}
        </h2>
      </div>
      {description && <p className="a11y-section-desc">{description}</p>}
      {(chip || action) && (
        <div className="a11y-section-head-aside">
          {chip}
          {action}
        </div>
      )}
    </div>
  );
}

/**
 * The status chip: square (never a pill — pills are for severity tags),
 * 24px tall, a tint behind ink of the same hue.
 *
 * `tone="critical"` is the only tone used for these, and it always
 * carries a word that says what the number means ("1 would fail today"), so
 * the colour is never the only carrier.
 */
export function StatusChip({
  tone = "critical",
  children,
}: {
  tone?: "critical" | "neutral";
  children: ReactNode;
}) {
  return <span className={`a11y-status-chip a11y-status-chip-${tone}`}>{children}</span>;
}
