import { describe, it, expect, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { digestAudit } from "../src/lib/reportDigest";
import { siteDocumentRows } from "../src/lib/siteDocuments";
import { fixKindForRule } from "../src/lib/testMethod";
import { undecidedExplanation } from "../src/lib/wcagPlain";
import { countSentence, whyAPerson } from "../src/components/Wcag22Readiness";
import { setLang } from "../src/lib/i18n";
import type { SiteAudit, SiteDocuments } from "../src/api/scanClient";

/**
 * What a site audit shows beside its pages: the documents they link to and
 * the WCAG 2.2 items. Both use the page report's components, whose sentences
 * were written for one page.
 */

const documents: SiteDocuments = {
  counts: { pdf: 3, word: 1, excel: 1, powerpoint: 0 },
  total: 5,
  otherSites: 1,
  pdfChecked: 0,
  items: [
    { url: "https://shop.example/prices.pdf", kind: "pdf", sameOrigin: true, text: "Price list", pageCount: 4 },
    { url: "https://shop.example/terms.pdf", kind: "pdf", sameOrigin: true, text: "Terms", pageCount: 1 },
    { url: "https://other.example/map.pdf", kind: "pdf", sameOrigin: false, text: "", pageCount: 1 },
    { url: "https://shop.example/form.docx", kind: "word", sameOrigin: true, text: "Order form", pageCount: 1 },
    { url: "https://shop.example/sizes.xlsx", kind: "excel", sameOrigin: true, text: "Sizes", pageCount: 1 },
  ],
};

const audit = (extra: Partial<SiteAudit> = {}) =>
  ({
    entryUrl: "https://shop.example/",
    scannedAt: "2026-12-20T10:00:00.000Z",
    pagesScanned: 4,
    pagesFailed: 0,
    averageScore: 80,
    pages: [],
    siteWide: [],
    conformance: { standard: "WCAG 2.1 AA", failed: 0, noIssuesFound: 0, needsReview: 0, total: 0, failedByLevel: { A: 0, AA: 0 }, criteria: [] },
    ...extra,
  }) as unknown as SiteAudit;

// The words for one page, which none of these sentences may use of a site.
const ONE_PAGE: Record<string, RegExp> = {
  en: /this page|this report/i,
  de: /diese[rs]? Seite|diesem Bericht/i,
  es: /esta página|este informe/i,
  fr: /cette page|ce rapport/i,
};

afterEach(() => setLang("en"));

describe("the documents a site's pages link to", () => {
  it("are two rows, PDFs and Office files, with how many of each", () => {
    const rows = siteDocumentRows(documents);
    expect(rows.map((r) => r.count)).toEqual([3, 2]);
    expect(rows[0].help).toMatch(/opens none/);
    // Marked as document work, as the page report's own rows are.
    for (const r of rows) expect(fixKindForRule(r.ruleId).key).toBe(fixKindForRule("pdf-linked-not-checked").key);
    // A rule the page report has words for would be shown with those words.
    for (const r of rows) expect(undecidedExplanation(r.ruleId)).toBeUndefined();
  });

  it("have no row for a kind the site has none of, and none at all without documents", () => {
    const pdfOnly = { ...documents, counts: { pdf: 1, word: 0, excel: 0, powerpoint: 0 } };
    expect(siteDocumentRows(pdfOnly).map((r) => r.ruleId)).toEqual(["pdf-linked-site"]);
    expect(siteDocumentRows(undefined)).toEqual([]);
  });

  it("say when some pages had more links than were read", () => {
    expect(siteDocumentRows(documents)[0].help).not.toMatch(/may be more/);
    expect(siteDocumentRows({ ...documents, pagesWithLinksNotRead: 1 })[0].help).toMatch(/1 page has more links/);
    expect(siteDocumentRows({ ...documents, pagesWithLinksNotRead: 3 })[0].help).toMatch(/3 pages have more links/);
  });
});

describe("the sentences a site audit borrows from the page report", () => {
  it.each(["en", "de", "es", "fr"])("speak of the site and never of one page, in %s", (lang) => {
    setLang(lang as "en");
    const said = [
      ...siteDocumentRows({ ...documents, pagesWithLinksNotRead: 2 }).map((r) => r.help),
      countSentence(1, true),
      countSentence(3, true),
      whyAPerson({ id: "3.3.8", whyManual: "The scan sees only the page it was given." }, true)!,
    ];
    for (const s of said) expect(s).not.toMatch(ONE_PAGE[lang]);
    // Translated, and not the English carried through.
    if (lang !== "en") {
      expect(said[0]).not.toMatch(/PDF documents the checked/);
      expect(countSentence(3, true)).not.toMatch(/findings on/);
    }
  });

  it("leave the page report's own words, and every other item's reason, alone", () => {
    expect(countSentence(1, false)).toBe("1 finding in this report");
    expect(whyAPerson({ id: "3.3.8", whyManual: "server words" }, false)).toBe("server words");
    expect(whyAPerson({ id: "3.2.6", whyManual: "server words" }, true)).toBe("server words");
    expect(whyAPerson({ id: "3.3.8" }, true)).toBeUndefined();
  });

  it("are what SiteAuditView asks for", () => {
    const view = fs.readFileSync(path.resolve(__dirname, "../src/components/SiteAuditView.tsx"), "utf8");
    expect(view).toMatch(/<Wcag22Readiness readiness=\{audit\.wcag22\} site \/>/);
    expect(view).toContain("siteDocumentRows(audit.documents)");
  });
});

describe("what the assistant is told of a site's documents", () => {
  it("gets the counts, the addresses, and that none was opened", () => {
    const told = digestAudit(audit({ documents })).linkedDocuments!;
    expect(told.checked).toMatch(/opens none/);
    expect(told.byKind).toEqual(documents.counts);
    expect(told).toMatchObject({ total: 5, onOtherSites: 1 });
    expect(told.documents[0]).toEqual({ url: "https://shop.example/prices.pdf", kind: "pdf", linkWords: "Price list", onPages: 4 });
    expect(told).not.toHaveProperty("listed");
    expect(told).not.toHaveProperty("countIsAFloor");
  });

  it("gets the first twenty of a long list, and is told so", () => {
    const items = Array.from({ length: 50 }, (_, i) => ({ ...documents.items[0], url: `https://shop.example/${i}.pdf` }));
    const told = digestAudit(audit({ documents: { ...documents, total: 50, items, pagesWithLinksNotRead: 2 } })).linkedDocuments!;
    expect(told.documents).toHaveLength(20);
    expect(told.total).toBe(50);
    expect(told.listed).toBe("the first 20");
    expect(told.countIsAFloor).toMatch(/2 of the pages/);
  });

  it("is told nothing where the pages link to none", () => {
    expect(digestAudit(audit()).linkedDocuments).toBeUndefined();
  });
});
