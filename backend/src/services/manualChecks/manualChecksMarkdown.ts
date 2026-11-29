import type { AccessibilityReport, ManualCheck, ManualCheckTarget } from "../../types/report.js";

/**
 * The manual checks as a document a tester works through.
 *
 * Markdown, like the tickets and the job summary: it reads as plain text,
 * renders in a pull request or a wiki, and an assistant can follow it. One
 * section for each page, one numbered check under it, with the page's own
 * elements, the steps, and what a pass and a fail look like.
 *
 * Selectors, labels and descriptions come from the scanned page. They are
 * that page's text, so a selector is set as code and nothing from the page
 * can open or close a Markdown block.
 */

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function code(value: string): string {
  return `\`${oneLine(value).replace(/`/g, "'")}\``;
}

/** Text from the page set as text: no Markdown of its own. */
function plain(value: string): string {
  return oneLine(value).replace(/([\\`*_{}[\]<>|#])/g, "\\$1");
}

export function criteriaLine(check: ManualCheck): string {
  return check.criteria
    .map((c) => `${c.id} ${c.name} (${c.level}${c.newIn22 ? ", new in WCAG 2.2" : ""})`)
    .join("; ");
}

function targetLine(target: ManualCheckTarget): string {
  return `- ${code(target.selector)}${target.label ? ` ${plain(target.label)}` : ""}${target.detail ? ` (${plain(target.detail.replace(/\.$/, ""))})` : ""}`;
}

function checkSection(check: ManualCheck, number: number): string[] {
  const lines: string[] = [`### ${number}. ${check.title}`, ""];
  lines.push(`WCAG ${criteriaLine(check)}`, "");
  lines.push(`**What the scan saw:** ${plain(check.found)}`, "");
  lines.push(`**Why a person:** ${check.why}`, "");
  lines.push(`**You need:** ${check.needs}`, "");
  if (check.targets.length > 0) {
    const more = check.targetCount - check.targets.length;
    lines.push(`**Where** (${check.targets.length} of ${check.targetCount}):`, "");
    for (const target of check.targets) lines.push(targetLine(target));
    if (more > 0) lines.push(`- and ${more} more on the page`);
    lines.push("");
  }
  lines.push("**Steps:**", "");
  check.steps.forEach((step, i) => lines.push(`${i + 1}. ${plain(step)}`));
  lines.push("");
  lines.push(`**Passes when:** ${check.pass}`, "");
  lines.push(`**Fails when:** ${check.fail}`, "");
  return lines;
}

export function manualChecksMarkdown(reports: AccessibilityReport[]): string {
  const lines: string[] = ["# Manual checks", ""];
  lines.push(
    "Checks a person makes by hand, written from what the scan saw on each page. A check is listed only when the page has what it tests. Nothing here is a finding, and none of it is counted in the score.",
    ""
  );
  let any = false;
  for (const report of reports) {
    const checks = report.manualChecks ?? [];
    lines.push(`## ${plain(report.url)}`, "");
    if (checks.length === 0) {
      lines.push(
        report.meta?.documentKind === "pdf"
          ? "This address is a PDF. Manual checks are written for web pages."
          : "No manual checks were written for this page.",
        ""
      );
      continue;
    }
    any = true;
    checks.forEach((check, i) => lines.push(...checkSection(check, i + 1)));
  }
  if (any) {
    lines.push(
      "Record each result with the page, the browser and the assistive technology used. A scan and these checks together still describe the pages tested, on the day they were tested."
    );
  }
  return lines.join("\n") + "\n";
}
