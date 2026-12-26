# US deadlines moved back a year; the standard did not change

Checked on 24 and 25 December 2026. This is general information, not legal advice.

The main change in official US web accessibility rules in 2026 is a delay. The Department of Justice and the Department of Health and Human Services each moved their website deadlines back one year. The standard in both rules is still WCAG 2.1 Level AA. No federal rule sets a web standard or a deadline for a private business. Federal agencies have a public set of test pages for comparing testing tools, and the scanner now uses it.

## Who has to do what, and by when

| Who runs the site | Rule | Standard | Date |
|---|---|---|---|
| State or local government, population 50,000 or more | ADA Title II, 28 CFR 35.200 | WCAG 2.1 AA | 26 April 2027 |
| Smaller government, or any special district | same | WCAG 2.1 AA | 26 April 2028 |
| Takes HHS money (Medicaid, for example), 15 or more employees | Section 504, 45 CFR 84.84 | WCAG 2.1 AA | 11 May 2027 |
| Takes HHS money, fewer than 15 employees | same | WCAG 2.1 AA | 10 May 2028 |
| Private business | ADA Title III | none set | none set |
| Federal agency, and what it buys | Section 508 | WCAG 2.0 A and AA | in force since 2018 |

**Law.** The Justice Department's interim rule of 20 April 2026 changed only the two dates ([Federal Register 2026-07663](https://www.govinfo.gov/content/pkg/FR-2026-04-20/html/2026-07663.htm); [ADA.gov guide](https://www.ada.gov/resources/small-entity-compliance-guide/)). The earlier dates, 24 April 2026 and 26 April 2027, are out of date. The exceptions are unchanged: archived content, older documents, third-party content, individual password-protected documents and older social media posts. The department says governments must give disabled people equal access to their services before the dates too. HHS made the matching change on 11 May 2026 ([Federal Register 2026-09266](https://www.govinfo.gov/content/pkg/FR-2026-05-11/html/2026-09266.htm)).

**Expected, not law.** The Justice Department says it may propose changes to the rule itself during the delay. No proposal was found. The National Federation of the Blind sued on 21 May 2026 to restore the earlier dates (D. Md., 1:26-cv-02007). It asked for summary judgment on 28 September; no ruling was found as of 18 November, and the source for that is a practitioner's summary, not the court docket.

**A Texas judgment that left the web rules alone.** On 23 September 2026 a federal court in Texas removed the "most integrated setting" parts of the health department's 2024 Section 504 rule (*Texas v. Kennedy*, N.D. Tex., 5:24-CV-225-H, [order and final judgment](https://www.aapd.com/wp-content/uploads/2026/09/125._Order_and_Final_Judgment.pdf)). The order lists what it removes: the definition in 45 CFR 84.10, the last sentence of 84.22(b), 84.43(d), 84.68(d), all of 84.76 and the last sentence of 84.93(b). The web, mobile app and kiosk sections (84.82 to 84.89) are not on the list, so the 11 May 2027 and 10 May 2028 dates stand. The states and the government asked for this judgment together and the court granted their joint motion; it was not a contested ruling. The other claims were dismissed without prejudice and the case is closed.

**Private businesses.** The Justice Department's guidance of 18 March 2022 is still published ([ADA.gov](https://www.ada.gov/resources/web-guidance/)). It says the ADA covers what a business open to the public offers on the web. It calls WCAG and the Section 508 standards helpful guidance and leaves the business to choose how it complies. It does not bind. Neither California nor New York has enacted a web standard for private businesses; New York's notice bills (S3237, A6898) are in committee. Businesses are sued all the same. Seyfarth Shaw, a law firm, counted 3,117 federal website suits in 2025, up from 2,452. UsableNet, a vendor, counted 5,114 including New York and California state courts, most against companies under $25 million in revenue. Neither is a court statistic.

**Section 508.** The standards still point to WCAG 2.0, and the Access Board has no rulemaking to update them ([Access Board](https://www.access-board.gov/about/cj2027.html)). The current VPAT template is 2.5Rev, April 2025 ([ITI](https://www.itic.org/policy/accessibility/vpat)). The scanner's draft says "VPAT 2.5"; its four conformance terms are the same in 2.5Rev.

**Overlays.** The FTC's order of 22 April 2025 made accessiBe pay $1 million and stop claiming its product makes a site WCAG-compliant without evidence ([FTC](https://ftc.gov/news-events/news/press-releases/2025/04/ftc-approves-final-order-requiring-accessibe-pay-1-million)). It is about one company's advertising and does not ban overlays.

**W3C.** WCAG 2.2 is the current standard. WCAG 3 is a working draft, latest 10 September 2026, and asks nothing of any site owner ([W3C](https://www.w3.org/TR/wcag-3.0/)).

**Not settled in 2026.** Kiosk rules: the Access Board's draft was withdrawn in January 2025 and no date is planned. The FCC proposed changes to its accessibility rules on 29 October 2026; comments close 11 January 2027.

## The US framework for comparing testing tools

The General Services Administration (GSA) publishes the [ICT Testing Baseline Alignment Framework](https://baselinealignment.section508.gov/): sample web pages with the result a tester should reach on each. A team runs its tool or process on them and sees where it disagrees with the federal tests for Section 508, the [ICT Testing Baseline for Web 3.1](https://ictbaseline.access-board.gov/web-baselines/) of April 2024.

The [repository](https://github.com/GSA/baselinealignment) dates from August 2017, so the framework is not new. The site was rebuilt in September 2026: each case now names its Baseline version and standard, and all of them download as JSON or CSV. GSA's [2026 assessment of Section 508](https://www.section508.gov/manage/section-508-assessment/2026/reading/) plans more cases and better reporting. No federal testing tool launched in 2026 was found.

There are 147 cases: 70 pages that should fail, 50 that should pass and 27 where the test does not apply. They cover WCAG 2.0 A and AA, and the Section 508 rule on media player buttons. GSA says they "do not constitute a complete accessibility test process or certification of a tool".

The scanner ran on all 147, with the AI review off, before this work and after it.

| The 70 pages that should fail | Before | After |
|---|---|---|
| Reported as a finding | 16 | 21 |
| Given as a check to do by hand | 34 | 39 |
| Neither | 20 | 10 |

Two of the last ten are reported under a neighbouring criterion. Three forms are marked "needs review". Three pages test the caption and description buttons of a media player, which WCAG does not ask for and the scanner does not test. Two are missed: low contrast inside a picture of text, and a page of five words marked with the wrong language.

On the other 77 pages the scanner reports the tested fault twice, and both stay. One is an image and one a form field, each with a description (`aria-describedby`) and no name. The Baseline accepts that and WCAG asks for a name.

The run also exposed a false alarm. Able Player, a video player built for keyboard and screen reader users, was reported as critical on all eleven of its pages because a click on the picture also plays the video. That is fixed.

Two related projects:

- The Access Board and the University of Maryland are writing a method that joins automated and manual tests on the same Baseline. It is due in fiscal year 2027 and nothing is published yet ([Access Board](https://www.access-board.gov/about/cj2027.html)).
- The new leads of the US Web Design System plan to automate its accessibility testing with AI code review. Its former lead says about 30% can be automated reliably ([FedScoop](https://fedscoop.com/trump-team-automate-uswds-accessibility-testing-ai/)).

## A11yNYC talks, 2025 and 2026

Twenty-two of twenty-four months were confirmed from the recordings at archive.org (`a11ynycMMYY`). December 2025 was not found; December 2026 was a social with no talk. The eleven talks of 2026 were read in full from their transcripts, and so were three of 2025: April, July and Damian Sian's in June. The other 2025 points come from published summaries, several of them marked AI-generated, and keyword searches.

| Date | Talk | Speaker |
|---|---|---|
| 7 Jan 2025 | Audio Description in Advertising | Eric Wickstrom, Liz Gutman (IDC) |
| 4 Feb 2025 | Older Adults and Digital Inclusion | Tom Kamber (OATS from AARP) |
| 4 Mar 2025 | Benchmarking Usability and the Cognitive A11y Frontier | Abid Virani, Alwar Pillai (Fable) |
| 3 Apr 2025 | Tools of the Trade: Accessibility Without the Cost | Jeremy Rivera (Deque) |
| 8 May 2025 | Championing Accessibility: Technical and Non-Technical Tips | Kai Wong, Asha Sachdeva (Teladoc Health) |
| 3 Jun 2025 | A11yNYC Goes to Civic Hall (lightning talks) | Raquel Ronzone, Keita Ohshiro, Indira Ardolic, Damian Sian |
| 8 Jul 2025 | Digital Accessibility's Gap: AI to Bridge Mobile and Web Barriers | Michael Bervell, Jason Tan (TestParty) |
| 5 Aug 2025 | Making Content Accessible for People with Limited English Proficiency | Irina Morozova |
| 9 Sep 2025 | Got Data, Now What? Storytelling Through Accessible Design | Dr. Angela Young |
| 7 Oct 2025 | Literacy Beyond Print | Chancey Fleet, Shane Smith (NYPL) |
| 4 Nov 2025 | From Reactive to Proactive: Building a Sustainable Accessibility Program | Lina Trifon (Ellevation Education) |
| 21 Jan 2026 | XR Social Accessibility in Practice | Thomas Logan (Equal Entry) |
| 3 Feb 2026 | Every Jira Ticket Is Your Accessibility Policy | Charlie Triplett |
| 3 Mar 2026 | Totally Listening: Using a Total Communication Approach | Molly Ziegler, Christina Lompado |
| 7 Apr 2026 | PDF to Accessible Markdown: Introducing Equalify Reflow | Blake Bertuccelli-Booth, Dylan Isaac (UIC) |
| 5 May 2026 | The Clarity of Social Accessibility | Peter Slatin |
| 2 Jun 2026 | Scaling Accessibility with Design Systems | Jesse Gardner (NYS ITS) |
| 7 Jul 2026 | The worldviews we build with | Elina Ashimbayeva |
| 4 Aug 2026 | From paramedic to aphasia advocate | Avi Golden |
| 1 Sep 2026 | Building Slack's simplified layout mode | Chris Xu, Lena Wang, Kaili Liang (Slack) |
| 14 Oct 2026 | Subways, Wheelchairs and Maps | Sasha Blair-Goldensohn (Google Maps) |
| 10 Nov 2026 | Introduction to the W3C Accessibility Guidelines (WCAG 3) | Rachael Bradley Montgomery (WCAG 3 editor) |

On AI checks:

- Models report faults that are not there. TestParty (July 2025) proposes a second agent that looks only for commonly invented errors. The scanner does this in code: sixteen kinds of "X is missing" claim are dropped when the page has X, and the report counts what was refused.
- One attendee's team gave Copilot faulty HTML and PDF files. It addressed 70% of the planted errors, and a good share of its repairs were faulty (July 2025). No data was published.
- TestParty put the share of web faults that automation finds at 25 to 30% by most accounts and about 50% by Deque's. Four chatbots, asked what AI could cover, guessed 70 to 95% (July 2025).
- Equalify Reflow (April 2026) gives each page its own agent, takes the words from a text extractor and logs every decision for a person to review.
- Models learned from poor websites and tend to add ARIA a page does not need (February 2026). The scanner's code suggestions are told to prefer plain HTML.

On testing:

- New York State's own reference site passed a scan while a logo and an illustration carried the same two-sentence description (June 2026). The scanner now lists different pictures that share a description.
- In Slack's canvas editor the Tab key types an indent, and F6 leaves (September 2026). The scanner no longer calls such an editor a keyboard trap.
- Slack's simpler layout helped people who use eye tracking, a head mouse or a screen reader, and made things worse for people who use a screen magnifier (September 2026). The zoom check now has a magnifier step.
- A speaker with aphasia no longer types and dictates his messages (August 2026). The screen reader check now has a voice control step.
- A ticket gets fixed when it says which key to press and what should happen (February 2026). The scanner's tickets now say so for 21 criteria.
- A scan with no errors does not show that a site is accessible (Deque, April 2025).
- WCAG 3 has about 260 requirements in draft. A candidate version is aimed at late 2027 or early 2028, and its editor says to keep working to WCAG 2.2 (November 2026).
- For plain language, aim for a 7th to 9th grade reading level and sentences of 15 to 25 words (August 2025).

None of the fourteen transcripts mentions accessibility overlays or Section 508.

## The sources the scanner already cites

| Source | Latest edition | Effect on the scanner's text |
|---|---|---|
| WebAIM Million | 2026 (30 March) | None. The same six failures in the same order: low contrast, missing image descriptions, missing form labels, empty links, empty buttons, missing language. 95.9% of home pages had a detected failure, up from 94.8% |
| WebAIM screen reader survey | No. 11, July to August 2026 | None; no line cites it. JAWS 55.0%, NVDA 32.9%, VoiceOver 6.5%; 67.8% go to headings first on a long page |
| WHO, disability | page dated 1 December 2026 | None. Still 1.3 billion people, one in six |
| WHO, vision | 10 February 2026 | None. At least 2.2 billion with a vision impairment |
| Click-Away Pound | 2019, still the latest | None |
| WCAG 2.2 | Recommendation, republished 12 December 2024 | None |

These figures were read once from the sources' pages and not checked a second time.

## What was changed

- Each finding names the federal Baseline test it fails, in the professional table, the CSV and SARIF files, the tickets and the MCP answer.
- Twelve of GSA's pages are part of the scanner's own tests. `backend/scripts/ict-baseline-run.mjs` scans all 147 and prints the table above.
- New findings: a form field that changes the page by itself (3.2.2), a visible field that Tab skips (2.1.1), and text that loses contrast under the pointer or on focus (1.4.3).
- New checks by hand: a review step before sending, CAPTCHAs, lines that look like headings, lists typed by hand, the page's language, and passages in another language.
- The assistant states the US rules above by who runs the site. It gives no old dates, tells no US business that it has a federal deadline or is exempt, and says of no tool that it is certified for Section 508.
- The scanner's backlog was worked through. What was built and what is open is in `docs/CHECKER-GAPS.md`.

## What to re-check

- A ruling in the National Federation of the Blind case, or a proposed rule from the Justice Department, would change the dates or the rule. The assistant is told to search first.
- Whether anyone appealed the Texas judgment was not checked on the docket. One law firm's analysis calls an appeal unlikely.
- Federal Register document 2026-22380 revises the health department's Section 504 regulation. Its text could not be read, so whether it touches the web sections is not known.
- federalregister.gov and ecfr.gov refused automated reads. The rule texts were read on govinfo.gov and ADA.gov; the codified text on eCFR was not read.
- California bill statuses came from search results, because the legislature's site refused automated reads.
