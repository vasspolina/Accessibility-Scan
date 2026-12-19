# Legal status of EN 301 549 v4.1.1 and the EAA facts the scanner's code states (as of 18 December 2026)

Checked on 18 December 2026. "Primary" = an EU institution, the Publications Office database, W3C, ETSI or a statute. "Secondary" = vendor blogs, trackers, law-firm notes.

## Has EN 301 549 v4.1.1 been cited in the Official Journal?

### Takeaway
No. As of 18 December 2026 there is no Commission implementing decision citing EN 301 549 v4.1.1 under Directive 2016/2102 or Directive 2019/882, and Implementing Decision (EU) 2021/1339 (which cites v3.2.1) is still in force and unamended. The latest expected date in circulation is 22 January 2027 (Deque, secondary); the Commission has announced no date. The code's core claim ("not yet cited; expected early 2027") is still true; only its "as of 19 November 2026" check date needs moving to 18 December 2026.

### Cited Findings
- PRIMARY, own query on 18 Dec 2026. The EU Publications Office database (Cellar SPARQL endpoint, the data behind EUR-Lex) is indexed through 18 December 2026 (latest 2026 decision date returned: 2026-12-18). A query for every act dated from 1 June 2026 whose English title contains "harmonised standard" together with "2019/882", "2016/2102" or "accessib" returned one hit only, a toys decision (2026/2716 of 11 December 2026, matched on "accessible aqueous media"). No accessibility decision exists. — [Publications Office SPARQL endpoint](https://publications.europa.eu/webapi/rdf/sparql)
- PRIMARY, same source. Harmonised-standards decisions adopted in the same weeks are indexed (2026/2539 and 2026/2540 of 17 Nov, 2026/2611 of 26 Nov, 2026/2710 and 2026/2716 of 11 Dec, 2026/2770 of 16 Dec 2026 on radio equipment), so the absence is not an indexing lag up to at least 16 December. — [Publications Office SPARQL endpoint](https://publications.europa.eu/webapi/rdf/sparql)
- PRIMARY, same source. Implementing Decision (EU) 2021/1339 (CELEX 32021D1339) carries `resource_legal_in-force = 1`; no later act amends or repeals it (the only works pointing at it are the 2021 and 2022 consolidations of Decision 2018/2048 and three 2022–2023 staff working documents). — [Publications Office SPARQL endpoint](https://publications.europa.eu/webapi/rdf/sparql); the act itself: [Implementing Decision (EU) 2021/1339](https://eur-lex.europa.eu/eli/dec_impl/2021/1339/oj)
- PRIMARY. The Commission's Web Accessibility Directive standards page, last updated 23 November 2026, still names EN 301 549 v3.2.1 and Implementing Decision 2021/1339 as the harmonised standard and does not mention v4.1.1 or a new decision. (The page's own text is stale in places: it still says the update to WCAG 2.2 will not finish until "2025 at the earliest", and gives both 12 and 18 August 2021 for v3.2.1.) — [European Commission, Web Accessibility Directive: standards and harmonisation](https://digital-strategy.ec.europa.eu/en/policies/web-accessibility-directive-standards-and-harmonisation)
- SECONDARY (state body). Ireland's National Disability Authority wrote that citation "is currently expected on 16 December 2026" and that until then "the standard currently in force remains V3.2.1 (2021), built on WCAG 2.1"; "there is no immediate compliance deadline attached to this release". That date has now passed without a citation (see the database check above). — [NDA, EN 301 549 published](https://nda.ie/news/en301549-published)
- SECONDARY (vendor). Deque, post of 8 September 2026: originally "on track to be cited in the journal around November 30, 2026"; an undated update in the post reads "Since the original release of this blog, this date has been changed to January 22, 2027." This is still the latest date I found anywhere. — [Deque, EN 301 549 v4.1.1 is final](https://www.deque.com/blog/en-301-549-v4-1-1-is-final-what-changed-what-it-means-and-what-you-should-do/)
- SECONDARY. sitebrunch (reviewed 16 Sep 2026): "No official date for the citation has been announced"; v3.2.1 was cited on 12 August 2021 by Implementing Decision (EU) 2021/1339 (OJ L 289, 12.8.2021); the 30 November 2026 date is the deadline for national standards bodies to announce the standard, not a citation date; the standard's foreword says the presumption of conformity with Directive (EU) 2019/882 arises only on citation; AccessibleEU (7 Sep 2026) confirmed v3.2.1 remains the reference with no new deadline. — [sitebrunch, EN 301 549: versions, V4.1.1 and legal status](https://www.sitebrunch.com/en/facts/en-301-549)
- SECONDARY. accessibilityteam.eu gives the standard's own transposition dates: national announcement (doa) 30 November 2026, national publication or endorsement (dop/e) 31 May 2027, withdrawal of conflicting national standards (dow) 31 May 2028. These are ETSI/CEN milestones, not Official Journal dates. — [AccessibilityTeam.eu, When does EN 301 549 V4.1.1 apply?](https://accessibilityteam.eu/guidance/en-301-549-v4-1-1-kiedy-obowiazuje)
- SECONDARY. Sources agree that no edition of EN 301 549 has ever been cited under the EAA (Directive 2019/882); v3.2.1 is cited only under the Web Accessibility Directive (2016/2102). — [sitebrunch](https://www.sitebrunch.com/en/facts/en-301-549)

### Inferences
- Two of the dates the code already records as missed (30 November, 16 December 2026) are both confirmed missed. "Early 2027" (`EXPECTED_FROM`) is still the right season; 22 January 2027 is the only specific date on offer and it is a vendor's, so the code's choice to name a season and say "expected" stands.
- Because no decision exists, there is no withdrawal date for v3.2.1's presumption of conformity and no transition period to report. When a decision does come, it will most likely amend or replace 2021/1339 and may add a first citation under 2019/882; the transition (how long v3.2.1 keeps its presumption) will be set in that decision's annexes and cannot be predicted now.
- A subtlety the code slides over: strictly, v3.2.1's Official Journal citation gives a presumption of conformity under the Web Accessibility Directive only. Under the EAA nothing is cited; v3.2.1 is the working reference by practice and by national law (e.g. the German BFSG ordinance points to the state of the art). Phrases like "what the European Accessibility Act currently points at" are a fair plain-language summary but not literally a citation under the EAA.

### Gaps
- EUR-Lex itself could not be read by an automated fetch (it returned an empty/challenge page), so the check was made on the Publications Office database behind it. A decision adopted on 17 or 18 December and not yet loaded would be missed; the database did hold documents dated 18 December.
- The Commission's EAA harmonised-standards page (single-market-economy.ec.europa.eu, "accessibility-products-and-services") returned 404 at the address tried, so I could not read what it lists.
- No Commission, ETSI or CEN-CENELEC JTB eAcc statement of an expected citation date was found. All dates come from NDA and Deque.

## Are the code's dates right: adopted 24 August 2026, published by ETSI 2 September 2026?

### Takeaway
Published 2 September 2026 is well corroborated. Adopted 24 August 2026 is supported by one secondary source only; I could not read it off the ETSI document itself.

### Cited Findings
- "On September 2, 2026, EN 301 549 v4.1.1 was officially published." (secondary) — [Deque](https://www.deque.com/blog/en-301-549-v4-1-1-is-final-what-changed-what-it-means-and-what-you-should-do/)
- Online publication on 2 September 2026; updates v3.2.1 of 2021 (state body) — [NDA](https://nda.ie/news/en301549-published)
- "was adopted on 24 August 2026"; "published on 2 September 2026" (secondary) — [AccessibilityTeam.eu](https://accessibilityteam.eu/guidance/en-301-549-v4-1-1-kiedy-obowiazuje)
- The ETSI deliverable exists at the v04.01.01 address (HTTP 200, 4.0 MB PDF), which is the primary document; its history table is where the adoption date is printed. — [ETSI EN 301 549 V4.1.1 PDF](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/04.01.01_60/en_301549v040101p.pdf)

### Inferences
- Nothing contradicts either date. Leave both as they are.

### Gaps
- The ETSI PDF downloaded but no PDF text tool was available in the sandbox, so the adoption date in its History table was not read. Someone opening the last page of the PDF can confirm 24 August 2026 in a minute.
- ETSI's EN 301 549 web page returned 404 at the address tried.

## Anything new since 19 November 2026 on EAA enforcement that changes a statement in the code?

### Takeaway
Nothing found that makes a code statement false. The German fine ceiling the studio chat states (€100,000) is still the statutory figure. No fine against a business under any EAA law was found; that picture comes from secondary trackers.

### Cited Findings
- § 37 BFSG: fines up to €100,000 for the serious cases, up to €10,000 for others (ceilings, not standard amounts); no fine and no court ruling on competitor warnings known (page dated 25 Sep 2026, secondary). — [barrierefreie-agenturen.de, BFSG-Durchsetzung](https://barrierefreie-agenturen.de/ratgeber/bfsg-durchsetzung/)
- The German market surveillance body (MLBF, Magdeburg) has a published surveillance strategy for services dated 8 January 2026 (primary document, title only read). — [MLBF, Marktüberwachungsstrategie Dienstleistungen](https://www.mlbf-barrierefrei.de/PDF/Markt%C3%BCberwachungsstrategie_Dienstleistungen.PDF?ObjSvrID=4290&ObjID=33&ObjLa=1&Ext=PDF&WTR=1&_ts=1780037738)
- Search summary of secondary trackers (not opened individually): 13 Commission infringement cases on EAA transposition open as of 28 November 2026 (incl. Germany, France, Netherlands, Poland); Lithuania's and Slovenia's closed 1 October 2026; no monetary fine to a business found as of 28 November 2026; a French court order against Carrefour with a €500/day penalty starting about 4 December 2026; a Dutch €25,000 fine reported by one site only and uncorroborated. — [complyloft EAA enforcement tracker](https://www.complyloft.com/accessibility/eaa/enforcement); [wcagauditor enforcement tracker](https://wcagauditor.com/enforcement/); [reguweb](https://reguweb.com/eaa-enforcement-2026/)

### Inferences
- The code makes no claim about enforcement counts, so none of this forces an edit. The studio chat's figures (EAA from 28 June 2025; up to €100,000 in Germany) remain correct.
- The studio chat's exemption line ("fewer than 10 employees and annual revenue under €2 million") matches the directive's microenterprise definition loosely (Art. 3(23): fewer than 10 persons and turnover or balance sheet not over €2 million); it is the studio's own copy and was not changed by anything since November.

### Gaps
- Tracker figures were read from search summaries, not from the Commission's infringement register; treat them as unverified. Nothing dated December 2026 from the MLBF or the Bundesfachstelle Barrierefreiheit was found.
- "Over €1,000,000 in some EU countries" (studio chat) was not checked against national statutes.

## Any change to WCAG itself since then that contradicts a line in the code?

### Takeaway
No. WCAG 2.2 is still the W3C Recommendation of 12 December 2024 (the republication with errata), 4.1.1 Parsing is still "Obsolete and removed", and WCAG 3.0 is still a Working Draft.

### Cited Findings
- Header: "W3C Recommendation 12 December 2024"; "Errata exists"; "4.1.1 Parsing (Obsolete and removed)" (primary). — [W3C, WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- WCAG 3.0: latest Working Draft found is 4 September 2025; an explainer Group Note draft dated 10 September 2026; W3C says it is not expected to be a completed standard "for a few more years" (primary, via search summary). — [W3C, WCAG 3.0 publication history](https://www.w3.org/standards/history/wcag-3.0); [WCAG 3 Introduction](https://www.w3.org/WAI/WCAG3)

### Inferences
- The widget line "WCAG 2.2 drops 4.1.1 Parsing…" (strings.ts:375) and the six-new-A/AA-criteria count remain right.

### Gaps
- The W3C history page was not opened directly; a WCAG 3.0 draft later than September 2025 may exist. It would not affect any line in the code.

## Statement-by-statement verdict on the code

### Takeaway
One fact needs a date refresh in three places (19 November → 18 December 2026, plus 16 December now confirmed missed); three older lines are out of date regardless (two widget comments still say "around October 2026", and one reader-facing string says EN 301 549 has not yet adopted WCAG 2.2, which it did on 2 September 2026).

### Cited Findings
All verdicts rest on the sources above: [Publications Office database](https://publications.europa.eu/webapi/rdf/sparql), [Commission WAD standards page](https://digital-strategy.ec.europa.eu/en/policies/web-accessibility-directive-standards-and-harmonisation), [Deque](https://www.deque.com/blog/en-301-549-v4-1-1-is-final-what-changed-what-it-means-and-what-you-should-do/), [NDA](https://nda.ie/news/en301549-published), [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/).

| # | File:line | Current text | Verdict | Corrected fact |
|---|---|---|---|---|
| 1 | `backend/src/services/conformance/wcag22Readiness.ts:7-10` | "…EN 301 549 v3.2.1 adopts and therefore what the European Accessibility Act currently points at. EN 301 549 v4.1.1 adopts WCAG 2.2. It was adopted on 24 August 2026 and published by ETSI on 2 September 2026." | Still true (24 Aug from one secondary source) | none |
| 2 | `wcag22Readiness.ts:12-15` | "…only once the Commission cites it in the Official Journal, and as of 19 November 2026 it has not: v3.2.1 is still the cited version." | True; check date stale | "as of 18 December 2026 it has not: v3.2.1 (Implementing Decision (EU) 2021/1339) is still the cited version" |
| 3 | `wcag22Readiness.ts:15-19` | "…the trackers then said 30 November and 16 December 2026; Deque's write-up of the final standard now gives 22 January 2027. None of these is a Commission announcement…" | True; can be sharpened | Both 30 November and 16 December 2026 passed with no citation (checked 18 December 2026). 22 January 2027 is still the latest date given, by Deque only |
| 4 | `wcag22Readiness.ts:136-141` `EXPECTED_FROM` | en "early 2027", de "Anfang 2027", es "principios de 2027", fr "début 2027" | Still right | none |
| 5 | `wcag22Readiness.ts:220` | `standard: "WCAG 2.2 Level AA (EN 301 549 v4.1.1)"` | True | none |
| 6 | `backend/src/services/chat/chatPrompt.ts:97` | "…Version 4.1.1 moves to WCAG 2.2 AA and was published on 2 September 2026. As of 19 November 2026 it was not yet cited in the Official Journal, so it did not yet carry legal weight; the citation was expected in early 2027 and that date has moved before…" | True; check date stale | "As of 18 December 2026 it was not yet cited in the Official Journal…; the citation was expected in early 2027 (22 January 2027 is the latest date given, not by the Commission) and that date has moved before" |
| 7 | `backend/src/services/merge/scoring.ts:83-90` | "…published on 2 September 2026, but it is not yet cited in the Official Journal, so v3.2.1 and WCAG 2.1 are still what the law points at (checked 19 November 2026…)" | True; check date stale | "(checked 18 December 2026…)". `WCAG22_ONLY` stays out of the score |
| 8 | `backend/src/types/report.ts:267-269` | "EN 301 549 v4.1.1 adopts it and was published on 2 September 2026; its citation in the Official Journal is still pending" | Still true | none |
| 9 | `widget-business/src/components/Wcag22Readiness.tsx:8-9` | "v4.1.1 adopts WCAG 2.2 and is expected to be cited in the Official Journal around October 2026." | OUTDATED (comment) | "…published on 2 September 2026; not cited as of 18 December 2026, expected early 2027" |
| 10 | `widget-business/src/api/scanClient.ts:137-138` | "What changes when EN 301 549 adopts WCAG 2.2, expected to be cited in the Official Journal around October 2026." | OUTDATED (comment) | same as row 9 |
| 11 | `widget-business/src/lib/strings.ts:371` (and de:377, es:379, fr:379) | "Not required until EN 301 549 adopts WCAG 2.2." | OUTDATED / imprecise (reader-facing) | EN 301 549 v4.1.1 adopted WCAG 2.2 on publication, 2 September 2026. The pending event is the citation: "Not required until EN 301 549 v4.1.1 is cited in the EU's Official Journal." |
| 12 | `backend/src/services/conformance/buildConformance.ts:213`; `wcagCriteria.ts:1-2`; `types/report.ts:247-248`; `scanPipeline.ts:644` | "WCAG 2.1 Level AA (EN 301 549)" as the legal bar; "the exact set EN 301 549 (and therefore the European Accessibility Act) requires" | Still true for the cited v3.2.1 | none now; these change on the day of citation |
| 13 | `widget-business/src/lib/strings.ts:728-729` (and translations) | "…EN 301 549 (which adopts WCAG 2.1 Level AA)…" in the statement template | True for v3.2.1; ambiguous now two versions exist | optional: "EN 301 549 v3.2.1 (which adopts WCAG 2.1 Level AA)" |
| 14 | `widget-business/src/lib/strings.ts:375` | "WCAG 2.2 drops 4.1.1 Parsing…" | True | none |
| 15 | `widget-business/src/lib/strings.ts:547` | "Germany's accessibility law, the BFSG, refers to this standard." | Not re-verified; nothing found that changes it | none |
| 16 | `widget-business/src/lib/strings.ts:737, 752, 757, 765` | EAA Article 14 (disproportionate burden: assess, document, keep five years, inform the authority), Article 13(2) and Annex V, market surveillance authorities | Directive text, unchanged; not affected by anything since November | none |
| 17 | `backend/src/services/studioChat/studioChat.ts:33` | EAA since 28 June 2025; "all point to WCAG 2.1 Level AA"; fines up to €100,000 in Germany and over €1,000,000 in some EU countries; exemption under 10 employees and €2 million | 28 June 2025 and €100,000 confirmed; "over €1,000,000" unverified; WCAG 2.1 AA still the bar | none (studio's own copy; do not edit) |

### Inferences
- The three things the header comment says move together on citation (`EXPECTED_FROM`, the `scoring.ts` comment, the checklist's standard line) do not move yet.
- Rows 9–11 were already wrong on 19 November; the earlier check missed them because they do not contain the words it searched for.

### Gaps
- `docs/`, the public site (`accessible-web-design/`) and tests were not searched for the same claims; the task named `backend/src` and the widget strings.
