import type { SiteDocuments } from "../api/scanClient";
import { t, tf } from "./strings";

/**
 * A site audit's linked documents as rows of UndecidedChecks, the list a page
 * report shows its own in.
 *
 * Rule ids of their own, and not the page report's: those are worded for one
 * page ("this page links to", "opens the first two"), and a site audit opens
 * no document at all. The ids keep the prefixes fixKindForRule reads, so the
 * rows are still marked as document work.
 */
export function siteDocumentRows(
  documents: SiteDocuments | undefined
): Array<{ ruleId: string; count: number; help: string; helpUrl?: string }> {
  if (!documents) return [];
  const { pdf, word, excel, powerpoint } = documents.counts;
  const unread = documents.pagesWithLinksNotRead ?? 0;
  const more = !unread
    ? ""
    : ` ${
        unread === 1
          ? t("1 page has more links than the scan reads, so there may be more documents.")
          : tf("{count} pages have more links than the scan reads, so there may be more documents.", { count: unread })
      }`;
  const office = word + excel + powerpoint;
  return [
    ...(pdf
      ? [
          {
            ruleId: "pdf-linked-site",
            count: pdf,
            help: `${t("PDF documents the checked pages link to. A site audit counts them and opens none. Paste a document's address into the scan to check it on its own.")}${more}`,
            helpUrl: "https://www.w3.org/WAI/WCAG21/Techniques/#pdf",
          },
        ]
      : []),
    ...(office
      ? [
          {
            ruleId: "office-linked-site",
            count: office,
            help: `${t("Word, Excel or PowerPoint files the checked pages link to. The scan counts them and never opens them. Open each one and run the accessibility checker built into Office, under Review.")}${more}`,
          },
        ]
      : []),
  ];
}
