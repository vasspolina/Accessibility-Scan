import { env } from "../../config/env.js";
import { logger } from "../../utils/logger.js";
import type { AccessibilityReport } from "../../types/report.js";

/**
 * Emailing a report.
 *
 * The one rule that shapes everything here: the body is rendered on the
 * server from the validated report, and NOTHING the caller writes is ever
 * placed in the message. An endpoint that mails caller-supplied text to a
 * caller-supplied address is a spam relay wearing this domain's sending
 * reputation, and reputation lost that way is slow and expensive to get
 * back. The caller chooses a recipient and supplies a report that had to
 * pass accessibilityReportSchema; it chooses no words.
 *
 * This renderer necessarily says the same things as the widget's
 * buildPlainSummary without being character-identical to it. That is a
 * knowing duplication: sharing the code would mean either shipping the
 * widget's renderer to the server or trusting text the client sent, and the
 * second is the thing this file exists to refuse.
 */

/* The severity word and the widget's advice beside it. The word is what
   "How the score works" below prices in points, so the list has to name it. */
const SEVERITY_LABEL = {
  critical: "Critical, fix first",
  serious: "Serious, fix soon",
  moderate: "Moderate, fix eventually",
  minor: "Minor, polish",
} as const;

const SEVERITY_ORDER = ["critical", "serious", "moderate", "minor"] as const;

export type SendResult =
  | { ok: true }
  | { ok: false; reason: "not_configured" | "rejected" | "failed" };

function renderText(report: AccessibilityReport): string {
  const scannedAt = new Date(report.scannedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  /* One fault, one line: findings are grouped by rule, so a page with the
     same fault in 14 places reads as one entry with a count. The report's
     own rule, and the difference between a list you can act on and a wall. */
  const groups = new Map<string, { title: string; severity: string; count: number }>();
  for (const f of report.findings) {
    /* ruleId is optional in the schema; a finding without one is its own
       group rather than being merged with every other unruled finding. */
    const key = f.ruleId ?? f.id;
    const existing = groups.get(key);
    if (existing) existing.count += 1;
    else
      groups.set(key, {
        title: f.title || f.description,
        severity: f.severity,
        count: 1,
      });
  }
  const ordered = [...groups.values()].sort(
    (a, b) =>
      SEVERITY_ORDER.indexOf(a.severity as (typeof SEVERITY_ORDER)[number]) -
      SEVERITY_ORDER.indexOf(b.severity as (typeof SEVERITY_ORDER)[number])
  );

  const lines = [
    `Accessibility scan: ${report.url}`,
    `Scanned ${scannedAt}`,
    "",
    `Score: ${report.score}/100`,
    "",
  ];

  if (ordered.length === 0) {
    lines.push("The scan found nothing to fix.");
  } else {
    lines.push("Issues found, most severe first:");
    for (const g of ordered) {
      const label = SEVERITY_LABEL[g.severity as keyof typeof SEVERITY_LABEL] ?? g.severity;
      lines.push(`- [${label}] ${g.title}${g.count > 1 ? ` (${g.count} elements)` : ""}`);
    }
  }

  lines.push(
    "",
    // The widget's heading and SCORE_POINTS (ScoreGauge.tsx), word for word:
    // the email and the screen must not disagree about what the number
    // counts. backend/test/scoreCopy.test.ts holds them together.
    "How the score works:",
    "- Each issue takes off 10 points if critical, 5 if serious, 2 if moderate and 1 if minor. Serious issues together take off at most 50 points, moderate 30 and minor 20. Critical issues have no limit.",
    "- The score excludes design notes, misleading patterns, AAA criteria, criteria new in WCAG 2.2 and AI findings.",
    "- A scan finds a third to half of accessibility issues, so a person has to look for the rest and verify AI findings. The score does not prove legal compliance.",
    "",
    `This address was entered in the accessibility scanner to receive the report for ${report.url}.`
  );
  return lines.join("\n");
}

export async function sendReportEmail(
  to: string,
  report: AccessibilityReport,
  /** A subject of the caller's own, for a mail that is about a change
   *  rather than a scan — the scheduler's "got worse". */
  subject?: string
): Promise<SendResult> {
  if (!env.MAIL_API_KEY || !env.MAIL_FROM) return { ok: false, reason: "not_configured" };

  const body = {
    from: env.MAIL_FROM,
    to: [to],
    subject: subject ?? `Accessibility scan: ${report.url}. ${report.score}/100`,
    text: renderText(report),
  };

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.MAIL_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return { ok: true };
    /* 4xx is our fault or the address's — a wrong key, an unverified
       MAIL_FROM domain, a mailbox the provider will not accept. Logged
       without the key and without the recipient: an address someone typed
       into a scanner is not ours to keep in a log. */
    const status = res.status;
    logger.warn({ status }, "Mail provider rejected the report email");
    return { ok: false, reason: status >= 400 && status < 500 ? "rejected" : "failed" };
  } catch (err) {
    logger.warn({ err: (err as Error).message }, "Mail provider request failed");
    return { ok: false, reason: "failed" };
  }
}
