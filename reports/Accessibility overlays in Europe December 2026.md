# Accessibility overlays in Europe: what is measured and what is not

25 December 2026. Compiled from 21 sources; the ten findings marked **checked** were each read at the source by three independent reviewers told to refute them, and none was refuted. Findings marked **lead** were read once at the source and not checked a second time. Several pages were read through a summarising fetch, so compare any quotation with the page before publishing it.

## The short answer

- **No published source measures overlay use across Europe**, by country, by sector, or public against private. Our own crawl, run after this review on 25 and 26 December 2026, is the first figure we know of: 334 of 16,665 popular websites in the EU (2.0%) load an overlay. See `research/overlays/REPORT.md`.
- **No one has counted how many live websites an overlay makes unusable with a screen reader**, in Europe or anywhere else. The question cannot be answered with a number today.
- The one European measurement is from Luxembourg's monitoring body: 19 of 93 audited public-sector sites had an accessibility menu, and on 16 of those 19 the menu caused at least one accessibility fault.
- The European Commission, the European Disability Forum, the German monitoring bodies and the German blind federation all say an overlay does not make a site meet the law. These are positions, with no figures behind them.
- The only enforcement action is American: the FTC's 2025 order against accessiBe ($1 million). No European ruling, fine or complaint was found.

## 1. How widely overlays are used

| Figure | Source, year | Method | Limits |
|---|---|---|---|
| 19 of 93 public-sector sites (20%) had an accessibility menu | Luxembourg SIP (the Web Accessibility Directive monitoring body), 2024 campaign, published 18 Mar 2025 | Simplified audits | **Checked.** Menus, not confirmed third-party overlays; one small country; public sector only |
| About 2% of websites load a known accessibility app: 2.1% desktop, 1.8% mobile in 2025, up from 1.0% and 0.8% in 2021 | HTTP Archive Web Almanac 2024 and 2025 | Global crawl, technology fingerprints | **Checked.** No country breakdown; not every detected product is an overlay, so 2% is an upper bound |
| Top 10 million sites, 2024: UserWay 0.71%, accessiBe 0.49%, AudioEye 0.45%, EqualWeb 0.04%. 2025: UserWay 0.81% | Web Almanac 2024, 2025 | Same crawl | **Checked.** Eye-Able, DIGIaccess and Recite Me are not fingerprinted, which means not reported, not zero |
| Eye-Able Assist on "several thousand websites" | Eye-Able statement, May 2024 | Vendor's own word | **Lead.** No count, no method |

No BuiltWith or similar market figure for Europe was retrieved.

## 2. Evidence of harm

**Measured**

- **Luxembourg, 2024 (checked).** 16 of the 19 sites with a menu (84%) had a menu that caused at least one fault. Average audit score: 61% for all 93 sites, 53% with a menu, 63% without. The body says part of the gap is caused by the menu or how it was fitted; a recurring fault was the high-contrast mode losing information. No screen reader testing is reported, no vendor is named, and 19 sites is too few for the score gap to be more than a correlation.
- **Kubesch, master's thesis, 2024 (checked, abstract only).** A WCAG 2.1 assessment plus a study with 21 people with permanent visual impairments. Overlays gave marginal benefit, in some cases hindered use, and participants preferred their own assistive technology. Not peer-reviewed.
- **Hartman and Gorichanaz, ASSETS '25 (checked, abstract only).** Three AI overlays on two purpose-built sites seeded with known errors. Automated tests showed improvement; keyboard and screen reader testing found major errors remained. US, two synthetic sites.
- **Makati, Tigwell and Shinohara, ASSETS 2024 (lead, read through a university summary).** A survey and interviews with blind and low-vision users in the US: as many as 42% had stopped using a site that had an overlay, most often because the site was less accessible than before.

**Opinion**

- **WebAIM practitioner survey, January 2021 (checked).** 67% by WebAIM's summary (69% from its table, 466 of 676) rated overlays not at all or not very effective; 72% among respondents with disabilities. Self-selected, mostly US, nearly six years old.
- **WebAIM Screen Reader User Survey #10, 2023–24 (checked).** It has no question on overlays. The WebAIM overlay figure often attributed to screen reader users comes from the practitioner survey.

## 3. What European bodies say

- **European Commission (checked).** Its web accessibility policy page, updated 23 November 2026: overlays, or any tool that does not make the website itself meet EN 301 549, "are not an appropriate solution", and faults are best fixed at the source. Guidance on a web page, not a binding act.
- **EDF and IAAP, 17 May 2023 (checked).** Overlays "do not make the website accessible or compliant with European accessibility legislation" and are no substitute for fixing the site. EDF adds that they can interfere with assistive technology and override user settings. Predates the European Accessibility Act's application in June 2025.
- **German federal and Länder monitoring bodies (lead, quoted by German UPA, 2025).** An inaccessible site does not become legally accessible through an overlay, and using one does not release the owner from fixing the site.
- **BFIT-Bund (lead).** Has a published overlay assessment; Luxembourg's body links it, and Eye-Able quotes its one favourable sentence (an overlay can add to a site that is already accessible). The assessment itself was not read.
- **DBSV (lead).** Recommends spending the effort on the site itself; an overlay is at most a supplement to an accessible site.
- **BIK (lead, via Lainey Feingold's EAA tracker, Dec 2025).** Use of a widget is reported to disqualify a site from BIK certification.
- **Luxembourg SIP (lead).** Does not ban menus; advises meeting the standard first and testing the menu.
- **Vendor side (lead).** Eye-Able says none of its products promise automatic conformance and that Assist is not meant for screen reader users. A W3C community group report of 4 November 2025, written partly by vendor staff, rates automatic keyboard-access repair as automatable "in no significant way".

Nothing was found from French DINUM or Arcom, or from any European Accessibility Act market surveillance authority.

## 4. Law and enforcement

- **FTC v. accessiBe (checked).** Final consent order, 22 April 2025: $1 million, and a bar on claiming its automated product makes any site WCAG-compliant without evidence, and on passing paid reviews off as independent. A settlement, not a court finding.
- **US lawsuits against sites with a widget (lead).** UsableNet's 2025 year-end report gives monthly counts that add to 1,416 of 5,114 digital accessibility suits (about 28%; the sum is ours, the page gives no annual total and does not define "widget"). UsableNet sells competing services.
- **Tribeca Skin Care v. accessiBe (lead).** Proposed class action filed 24 June 2024 in New York by a customer who was sued while the widget was installed. Outcome not checked.
- **Europe.** No complaint, ruling or fine concerning an overlay was found. That is an absence in what was retrieved, not proof none exists.

## 5. Our own study

Two measurements would fill the gaps:

1. **Prevalence.** Crawl European sites (by country and sector) with a fingerprint list that includes the European products, each fingerprint read from the vendor's own documentation.
2. **Harm.** On sites that carry an overlay, run the same screen reader tasks with the overlay loaded and with its script blocked, and report the difference per site.

The first is done for the 1,000 most visited sites in each of the 27 EU countries: 2.0% overall, from 0.1% in Belgium to 5.5% in Greece. The split by sector is not: the site list does not name sectors.

The second is done in part. On 158 home pages compared before and after the overlay was added, nothing measured about the existing page changed on 114. UserWay gave names to 632 links and buttons that had none, and 518 of those names do not say what the link or button is for. This compares what the browser passes to a screen reader; it is not a screen reader test.

## Sources

- Luxembourg SIP, 18 Mar 2025: https://accessibilite.public.lu/en/news/2025-03-18-menus.html
- Web Almanac 2024, 2025: https://almanac.httparchive.org/en/2024/accessibility · https://almanac.httparchive.org/en/2025/accessibility
- Kubesch thesis, AccessibleEU listing: https://accessible-eu-centre.ec.europa.eu/content-corner/digital-library/impact-web-accessibility-overlays-usability-and-user-experience-people-permanent-visual-impairments_en
- Hartman and Gorichanaz: https://researchdiscovery.drexel.edu/esploro/outputs/conferenceProceeding/Evaluating-AI-Powered-Website-Accessibility-Overlays/991022124362404721
- Makati et al., summary: https://create.uw.edu/accessibility-overlays-can-make-websites-less-accessible
- WebAIM: https://webaim.org/projects/practitionersurvey3/ · https://webaim.org/projects/screenreadersurvey10/
- European Commission: https://digital-strategy.ec.europa.eu/en/policies/web-accessibility
- EDF and IAAP: https://www.edf-feph.org/accessibility-overlays-dont-guarantee-compliance-with-european-legislation/
- German UPA position paper: https://germanupa.de/sites/default/files/2025-06/germanupa_ak_barrierefreiheit_positionspapier.pdf
- Der Paritätische: https://www.der-paritaetische.de/alle-meldungen/mit-overlay-tools-mehr-digitale-barrierefreiheit-erreichen/
- Eye-Able statement: https://help.eye-able.com/hubfs/Statement%20on%20Overlays%20and%20why%20Eye-Able%20isnt%20one.pdf?hsLang=en
- W3C community group report: https://www.w3.org/community/reports/a11yedge/CG-FINAL-a11yedge-capabilities-20251104/
- FTC: https://www.ftc.gov/news-events/news/press-releases/2025/04/ftc-approves-final-order-requiring-accessibe-pay-1-million
- UsableNet 2025: https://info.usablenet.com/2025-year-end-digital-accessibility-lawsuit-report-plain-text
- Lainey Feingold: https://www.lflegal.com/2024/07/accessibe-class-action/ · https://www.lflegal.com/lf-country/european-accessibility-act-eaa-enforcement-and-implementation/
- netzpolitik.org on the German municipal atlas: https://netzpolitik.org/2024/barrierefreiheit-wie-ein-atlas-in-die-irre-fuehrt/
