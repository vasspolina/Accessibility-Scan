# Accessibility-overlay vendor table (backend/src/services/overlay/analyzeOverlay.ts), checked 18 December 2026

How this was checked. Three kinds of evidence, named per row:
- **Own site (browser)**: the vendor's public site loaded in a desktop Chromium (the app's browser pane, UA `Chrome/156 … Claude/19`), `document.scripts` and the marker selector read from the live DOM.
- **Served file**: the script fetched with curl from the vendor's CDN and searched as text for the marker name.
- **Docs**: the vendor's help-centre page read today.
No code was edited. Nothing below comes from a technology-profiler list or from memory.

## 1. For each row in VENDORS: is the script address and the widget marker still what the vendor documents or serves?

### Takeaway
Seven of nine rows are confirmed on both script and marker today (accessiBe, AudioEye, EqualWeb, Accessibly, Eye-Able, DIGIaccess, AllAccessible). UserWay's script address is confirmed but its marker could not be checked (the CDN answered 403 to this network), and the Equally AI row's "Own site" evidence no longer exists because equally.ai now redirects to AudioEye.

### Cited Findings

| Row | Lines (script / marker) | Current regex | Current marker | Verdict |
|---|---|---|---|---|
| accessiBe | 86–94 (92 / 93) | `/^acsbapp\.com\/apps\/app\//i` | `access-widget-ui` | **confirmed** (Docs + Own site + Served file) |
| UserWay | 95–110 (108 / 109) | `/^cdn\.userway\.org\/widget(?:\.js\|app\/)/i` | `#userwayAccessibilityIcon` | script **confirmed** (Own site + Docs); marker **could not be checked** |
| AudioEye | 111–121 (119 / 120) | `/^ws(?:m\|v3)cdn\.audioeye\.com\//i` | `#ae_app > .ae-module` | **confirmed** (Own site) |
| EqualWeb | 122–131 (129 / 130) | `/^(?:cdn\.equalweb\.com\/core\/[^/]+\/accessibility\.js\|aacdn\.equalweb\.com\/widget\.js)/i` | `#INDshadowRootWrap` | `cdn.equalweb.com/core/…` half and marker **confirmed** (Own site + Served file); `aacdn.equalweb.com/widget.js` half **could not be checked** |
| Equally AI | 132–139 (137 / 138) | `/^widget\.equally\.ai\//i` | `equally-widget-ui` | **changed**: vendor acquired by AudioEye, own site gone; the file is still served and still defines the element (Served file) |
| Accessibly | 140–149 (147 / 148) | `/^(?:dash\.accessibly(?:app\.com\|\.app)\/widget\/\|cdn\.accessibly\.app\/accessibly\/)/i` | `#accessiblyAppWidgetButton` | **confirmed** (Own site + Served file); the Docs page was not re-read |
| Eye-Able | 150–160 (158 / 159) | `/^(?:cdn\.eye-able\.com\|www\.eye-able-cdn\.com)\/(?:public\/js\/\|configs\/)/i` | `#eyeAble_container_ID` | **confirmed** (Own site help.eye-able.com + Served file); the comment's Docs URL has moved |
| DIGIaccess | 161–168 (166 / 167) | `/^download\.digiaccess\.org\/digiaccess/i` | `digiaccess-widget` | **confirmed** (Own site) |
| AllAccessible | 169–180 (178 / 179) | `/^api\.allaccessible\.org\/(?:widget\|app)\/[^/]+\.js$/i` | `#aacx-modal.aacx-widget-modal` | **confirmed** (Docs + Own site) |

Per-row detail:

**accessiBe**
- Docs: the "How to uninstall accessWidget" article still shows the inline loader with `https://acsbapp.com/apps/app/dist/js/app.js` and `acsbJS.init();` (article `<time>` 2025-09-03) — [accessiBe Help Center](https://support.accessibe.com/hc/en-us/articles/28993202078354-How-to-uninstall-accessWidget) (read in the browser; WebFetch got 403).
- Own site (browser): `document.scripts` holds `https://acsbapp.com/apps/app/dist/js/app.js`; four `<access-widget-ui>` elements, each a child of `<body>`, each with a shadow root — [accessibe.com](https://accessibe.com/).
- Served file: `app.js` answers 200 (932,628 bytes) and contains `static RefTagName="access-widget-ui"` — [acsbapp.com app.js](https://acsbapp.com/apps/app/dist/js/app.js).

**UserWay**
- Own site (browser): `document.scripts` holds `https://cdn.userway.org/widget.js`; the page source carries `<script id="uw-script" data-account="1c9dnQkJMU">` — [userway.org](https://userway.org/).
- Docs: the install article (dated September 4, 2026) tells the reader to search the page source for `cdn.userway.org/widget.js` and check `data-account`; it shows no full tag and does not mention Level Access — [help.userway.org install guide](https://help.userway.org/en/articles/15592167-how-to-install-and-get-started-with-the-userway-accessibility-widget).
- Docs: the pinned-version article (dated December 1, 2024) still shows `https://cdn.userway.org/widgetapp/2024-11-27-07-45-03/widget_app_1732693503366.js` — [help.userway.org fixed version](https://help.userway.org/en/articles/10219337-load-a-fixed-version-of-the-userway-javascript-via-the-userway-cdn).
- Marker could not be checked: `https://cdn.userway.org/widget.js` answered **HTTP 403, body "temporarily unavailable"** (23 bytes, via CloudFront) to curl with a Chrome UA, to curl's default UA, and to `fetch()` from userway.org in the browser. So the widget did not start on userway.org, `#userwayAccessibilityIcon` was absent, and the loader source (where the `/(bot|crawler)/i` check in the row's comment was read) could not be re-read — [cdn.userway.org/widget.js](https://cdn.userway.org/widget.js).
- userway.org's own markup now holds a `button#uw-widget-custom-trigger.uw-widget-custom-trigger` (a custom trigger written into the site's page, not built by widget.js) — [userway.org](https://userway.org/).

**AudioEye**
- Own site (browser): `document.scripts` holds `https://wsmcdn.audioeye.com/aem.js`, `https://wsv3cdn.audioeye.com/bootstrap.js?h=1a4ea0d690aa33a4b4e6d9872dab8eae` and `https://wsv3cdn.audioeye.com/static-scripts/v2/2026-12-15/loader.bundle.js`; `div#ae_app` exists with children `div#ae_helpers.ae-module`, `div#ae_compliance.ae-module` and three `span#ae_placeholder_*`; `#ae_app > .ae-module` matches — [audioeye.com](https://www.audioeye.com/).
- Served file: `aem.js` (1,106 bytes) builds `"https://wsv3cdn.audioeye.com" + "/bootstrap.js?" + (h ? "h="+h : "d="+hostname)` and appends it to `<body>` — [wsmcdn.audioeye.com/aem.js](https://wsmcdn.audioeye.com/aem.js).
- `bootstrap.js` with no query, or with `?d=www.audioeye.com` from curl, answers 404; with the site hash in the browser it loads. This does not affect the regex (query strings are stripped and the host matches).

**EqualWeb**
- Own site (browser): `document.scripts` holds `https://cdn.equalweb.com/core/5.2.8/accessibility.js` (same version as on 22 November); `div#INDshadowRootWrap` is a child of `<body>` — [equalweb.com](https://www.equalweb.com/).
- Served file: `accessibility.js` 5.2.8 answers 200 (47,330 bytes) and creates `INDshadowRootWrap` — [cdn.equalweb.com](https://cdn.equalweb.com/core/5.2.8/accessibility.js).
- `https://aacdn.equalweb.com/widget.js`: the sandbox proxy returned 502 on CONNECT, and the install page that showed this address was not found again (equalweb.com answers curl with a Cloudflare challenge; the one install-like link read in the browser, `/platform/accessibility_widget/`, was not opened). Could not be checked.

**Equally AI**
- `https://equally.ai/` answers 301 to `https://www.audioeye.com/equallyai/`, titled "Equally AI Is Now Part of AudioEye" — [audioeye.com/equallyai](https://www.audioeye.com/equallyai/).
- That page says: "AudioEye acquired Equally AI, and all accounts and services are now managed through AudioEye", "The JavaScript on your website has been transitioned to AudioEye", and that ARIA, the free compliance checker, "has been retired" — [audioeye.com/equallyai](https://www.audioeye.com/equallyai/).
- Served file: `https://widget.equally.ai/equally-widget.min.js` still answers 200 (276,859 bytes, `Last-Modified: Wed, 05 Aug 2026`), still calls `customElements.define("equally-widget-ui", …)`, and contains no occurrence of "audioeye" — [widget.equally.ai](https://widget.equally.ai/equally-widget.min.js).

**Accessibly**
- Own site (browser): `document.scripts` holds `https://dash.accessiblyapp.com/widget/df78635d-6e72-4b99-a230-bf49fd606873/autoload.js` and `https://cdn.accessibly.app/accessibly/2.0.3/accessibly.js` (same version as on 22 November); `div#accessiblyAppWidgetButton` is present — [accessiblyapp.com](https://accessiblyapp.com/).
- Served file: `accessibly.js` 2.0.3 answers 200 and contains `accessiblyAppWidgetButton` 30 times; the same widget id also answers 200 on the documented host `dash.accessibly.app/widget/<id>/autoload.js` — [cdn.accessibly.app](https://cdn.accessibly.app/accessibly/2.0.3/accessibly.js).

**Eye-Able**
- Own site (browser), new evidence: the vendor's help centre runs its own product from the CDN. `document.scripts` holds `https://cdn.eye-able.com/configs/help.eye-able.com.js` and `https://cdn.eye-able.com/public/js/eyeAble.js`, and `div#eyeAble_container_ID` is a child of `<body>` with a shadow root — [help.eye-able.com](https://help.eye-able.com/en/integrating-eye-able-assist-into-websites).
- Served file: `eyeAble.js` answers 200 with an identical size (753,801 bytes) on `cdn.eye-able.com` and `www.eye-able-cdn.com`; it contains `eyeAble_container_ID` (19 times) and `eyeAble_createShadowDOM` — [cdn.eye-able.com](https://cdn.eye-able.com/public/js/eyeAble.js).
- Docs moved: `https://services.eye-able.com/en/installation` (named in the row's comment) now answers 301 to `https://eye-able.com/`. The current help article shows no snippet and says "You can always find the latest instructions in your Eye-Able Dashboard under Assist / Installation" — [help.eye-able.com](https://help.eye-able.com/en/integrating-eye-able-assist-into-websites). The CSP article names `cdn.eye-able.com` as the host to allow — [help.eye-able.com CSP](https://help.eye-able.com/en/which-content-security-policy-directives-must-be-enabled-for-eye-able-software-to-work-correctly).
- eye-able.com itself still serves a self-hosted copy (`https://eye-able.com/eye-able/eye-able.js`) and the container element was not in its document, as on 22 November — [eye-able.com](https://eye-able.com/).
- The help centre also loads scripts the regex does not cover and that belong to other Eye-Able products: `https://access.eye-able.com/access/eyeAbleAccess.js` with `https://access.eye-able.com/configs/help.eye-able.com.js`, and `https://translate-cdn.eye-able.com/configs/…` — [help.eye-able.com](https://help.eye-able.com/en/integrating-eye-able-assist-into-websites).

**DIGIaccess**
- Own site (browser): digiaccess.org (redirects to www.digiaccess.org) loads `https://download.digiaccess.org/digiaccess` and `https://download.digiaccess.org/digiaccess/tool?lang=de`; one `<digiaccess-widget>` element is present — [digiaccess.org](https://www.digiaccess.org/).

**AllAccessible**
- Docs: the Universal JavaScript Installation Guide ("Updated over 2 weeks ago") sets `id` to `allAccessibleWidget`, `data-accessible-account-id`, and `src` to `https://api.allaccessible.org/widget/YOUR_ACCOUNT_ID.js` — [support.allaccessible.org](https://support.allaccessible.org/en/articles/12559882-universal-javascript-installation-guide).
- Own site (browser): `document.scripts` holds `https://api.allaccessible.org/widget/KzxtGiHCH0Z7ee.js` and `https://api.allaccessible.org/app/1KKbAgL0NPsyHKqxOYXGdV3c.js?wv=2.0.8.43`; `div#aacx-modal.aacx-widget-modal.aacx-widget-exclude` is a child of `<body>` with `aria-label="Accessibility Menu"` — [allaccessible.org](https://www.allaccessible.org/).
- Served file: the widget loader's chunk base is `https://cdn.allaccessible.org/widget/v2.0.8.43/` (files named `ldr.<n>.<hash>.js`), and the site also loads `https://cdn.allaccessible.org/widget/scanner/audit-scanner.min.js`; neither host+path is covered by the regex — [api.allaccessible.org widget loader](https://api.allaccessible.org/widget/KzxtGiHCH0Z7ee.js).

### Inferences
- No regex or marker in the table needs a new value on today's evidence. The two things that changed are in the comments: Eye-Able's Docs URL (now a redirect; the help centre is the working source, and it also gives the Own-site marker reading the comment says could not be had), and Equally AI's "Own site only" basis.
- The AllAccessible `cdn.allaccessible.org/widget/…` chunks only appear after the `api.allaccessible.org/widget/<id>.js` loader, which comes first in document order, so the row still names the vendor without them. Adding the host would only matter for a page that serves the chunk without the loader.
- UserWay's 403 was the same for a browser and for curl, so it looks like a block on this network's address or an outage, not a change of address; the vendor's own site and September 2026 docs still name `cdn.userway.org/widget.js`. This is an inference, not a reading of the loader.
- For Equally AI the row still matches the file customers load (it defines `equally-widget-ui`), but AudioEye states the JavaScript "has been transitioned to AudioEye". The served file shows no AudioEye reference, so the two statements were not reconciled; a page with the Equally script may show Equally's widget, AudioEye's, or both.

### Gaps
- UserWay marker `#userwayAccessibilityIcon` and the loader's `/(bot|crawler)/i` user-agent check: could not be checked (CDN 403 "temporarily unavailable"). Needs a retry from another network.
- EqualWeb `aacdn.equalweb.com/widget.js` and the `login.equalweb.com` documentation: could not be checked.
- Accessibly's platform guides (the Docs source for `dash.accessibly.app`): not re-read; only the host's live answer was checked.
- AudioEye and DIGIaccess remain "Own site only"; no public snippet was looked for again.
- Whether a live Equally AI customer page now shows `equally-widget-ui`, `#ae_app`, or both: no customer page was examined.

## 2. Has any vendor in the table been renamed, merged or shut down, or moved its CDN?

### Takeaway
One change: Equally AI is now part of AudioEye and equally.ai redirects to audioeye.com/equallyai. UserWay still trades under its own name under Level Access, and no vendor in the table has moved its CDN host.

### Cited Findings
- equally.ai returns 301 to `https://www.audioeye.com/equallyai/`; the page says AudioEye acquired Equally AI, accounts are managed through AudioEye, and the customer JavaScript "has been transitioned to AudioEye" — [audioeye.com/equallyai](https://www.audioeye.com/equallyai/). The row's comment records equally.ai as a working site on 22 November 2026, so the redirect is newer than that; search results still list equally.ai pages titled "Equally AI has been acquired by AudioEye (Nasdaq: AEYE)", so the acquisition itself was announced on the old site before the redirect — [equally.ai](https://equally.ai/).
- maxaccess.io returns 301 to `https://www.audioeye.com/ability/` ("Ability is Now Part of AudioEye"). That page says the free Max Access toolbar, Toolbox and Plugin are being sunset, migration began Q4 2025, and paid Max Access customers get "a javascript redirect so the AudioEye platform will begin working automatically on the cutover date" — [audioeye.com/ability](https://www.audioeye.com/ability/). This matches the file's note at lines 78–79.
- UserWay: its own site says the brand continues to operate as its own brand with the widget available through userway.org; Level Access's acquisition was announced as completed in March 2024 — [userway.org/llm-info](https://userway.org/llm-info/), [Level Access press release](https://www.levelaccess.com/news/level-access-acquires-userway/). The September 2026 install article does not mention Level Access — [help.userway.org](https://help.userway.org/en/articles/15592167-how-to-install-and-get-started-with-the-userway-accessibility-widget).
- AudioEye's Q3 2026 results release (dated October 26, 2026) names neither Equally AI nor Ability; it only lists acquisition expenses — [SEC exhibit 99.1](https://www.sec.gov/Archives/edgar/data/1362190/000110465926118780/aeye-ex99d1.htm).
- Script hosts unchanged since 22 November for accessiBe, AudioEye, EqualWeb (`cdn.equalweb.com/core/5.2.8`), Accessibly (`2.0.3`), Eye-Able (both hosts), DIGIaccess and AllAccessible — sources as in section 1.

### Inferences
- The Equally AI row is the only one whose vendor name is now out of date as a company. Options for the writer: keep the row (the script and element still exist) and say in the comment that the product belongs to AudioEye and the Own-site evidence is from 22 November; or watch for the script to start loading AudioEye.
- If Max Access customers' scripts redirect to AudioEye, such pages would be named AudioEye by the existing row only if the redirect ends on `wsmcdn`/`wsv3cdn.audioeye.com`; this was not observed.

### Gaps
- The date and terms of AudioEye's acquisition of Equally AI: no press release or filing found. The date equally.ai began redirecting is unknown beyond "after 22 November 2026" (from the row's comment).
- No Level Access newsroom page was read for a UserWay rename in November–December 2026; the search found none.

## 3. Is there a missing overlay vendor whose script address and widget element can be read on its own documentation or site?

### Takeaway
None can be reported as addable from today's reading. Recite Me, the only candidate examined, still behaves as the file's note says. The other candidates were not examined.

### Cited Findings
- Recite Me (Own site, browser): reciteme.com still carries an inline loader with `var serviceUrl = "//api.reciteme.com/asset/js?key="`, `autoLoad = false` and `enableFragment = "#reciteEnable"`; before any click `document.scripts` held no `api.reciteme.com` script and no element with "recite" in its id existed. The only reciteme.com scripts in the document were `crm.reciteme.com/tracking/….js` and `crm.reciteme.com/embed/forms.js` — [reciteme.com](https://reciteme.com/).
- Recite Me's page source also names `https://embed.reciteme.com/autofix/cf3006ac-66f5-4c1d-b292-9b77fdf95915.js`. That file is not a toolbar: on window load it fetches a JSON list of `{selector, action, attr}` items for the current URL and edits the matching elements (add/edit attributes or inner text). It was not among `document.scripts` in the browser reading — [embed.reciteme.com autofix](https://embed.reciteme.com/autofix/cf3006ac-66f5-4c1d-b292-9b77fdf95915.js).

### Inferences
- Recite Me stays out for the toolbar on the file's own rule (a scan presses nothing). Its "autofix" script is a second product that rewrites markup at load without a visible widget; it has a script address but no widget element, so it does not fit the table's two-evidence shape as it stands. Whether to name it is a design question, and it needs its own reading (how it is embedded on a customer site, from Recite Me's docs) first.

### Gaps
- Not examined at all: Accessibly's competitors named in the brief (Sienna, One Click Accessibility, Monsido/Acquia PageAssist, Silktide toolbar, Userback, AccessibilityChecker/Allyable), and Eye-Able's other products seen on its help centre (`access.eye-able.com/access/eyeAbleAccess.js`). No claim is made about any of them.
- Recite Me's documentation for the autofix script and the reason it was absent from `document.scripts` (consent tool, lazy load) were not read.

## 4. Regulatory or legal news about overlays since late November 2026

### Takeaway
No ruling, regulator action or enforcement dated after 22 November 2026 was found. The standing facts are the FTC's 2025 order against accessiBe and a pending class action against UserWay, the second known here only from secondary sources.

### Cited Findings
- The FTC approved a final order requiring accessiBe to pay $1 million over its compliance claims (proposed January 2025, final April 2025) — [FTC press release](https://ftc.gov/news-events/news/press-releases/2025/04/ftc-approves-final-order-requiring-accessibe-pay-1-million).
- Secondary, not verified against the docket: a class action against UserWay was reported to have had a magistrate judge recommend in February 2026 that key claims proceed — [accessibility.build blog](https://accessibility.build/blog/overlay-lawsuits-2026-userway-class-action). Sources disagree on the court and filing date.
- AudioEye publishes a page disputing the Overlay Fact Sheet's description of it and states no equivalent FTC action exists against it (vendor's own claim) — [audioeye.com](https://www.audioeye.com/lp/what-the-overlay-fact-sheet-gets-wrong/).

### Inferences
- Nothing found changes the probe's stance (a statement of what was on the page, no judgement of the product).

### Gaps
- Two web searches returned nothing dated November–December 2026; that is absence of search results, not proof nothing happened. EU authorities' statements, California AB 2190's status (mentioned by one secondary source, unverified) and the UserWay docket were not read at primary sources.
