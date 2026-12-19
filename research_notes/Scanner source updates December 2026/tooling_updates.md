# Tooling and rule-source updates for the scanner, as of 18 December 2026

Pinned versions are the resolved versions in `backend/package-lock.json`. "Latest" and release dates were read from the npm registry on 18 Dec 2026. Advisories come from `npm audit` run against the lockfile the same day (17 packages flagged: 2 critical, 9 high, 6 moderate). File references are relative to `backend/`. No code was edited.

| Package | Pinned (released) | Latest (released) | Verdict |
|---|---|---|---|
| axe-core | 4.14.1 (16 Nov 2026) | 4.14.1 (16 Nov 2026) | No action: already on latest |
| playwright / @playwright/test | 1.61.1 (23 Jun 2026) | 1.66.1 (17 Dec 2026) | Optional upgrade, with fixture re-run; no advisory |
| fastify | 5.10.0 (5 Jul 2026) | 5.12.10 (15 Dec 2026) | Upgrade (in-range, 7 advisories) |
| @fastify/static | 8.3.0 (17 Oct 2025) | 11.0.0 (26 Nov 2026) | Upgrade (major, 4 advisories) |
| zod | 3.25.76 | 4.6.7 | Advisory open; fix is a major |
| sharp | 0.33.5 (16 Aug 2024) | 0.35.6 (28 Nov 2026) | Advisory open; fix is a 0.x minor bump flagged as breaking |
| vitest | 4.1.10 | 5.1.2 (4.x line: 4.1.12) | Upgrade to 4.1.12 (dev only) |
| pdfjs-dist | 4.10.38 (1 Jan 2025) | 6.5.438 (1 Nov 2026) | No advisory reported; no action |
| html-validate | 11.5.6 (12 Jul 2026) | 11.29.0 (13 Dec 2026) | No advisory reported; not researched further |
| @anthropic-ai/sdk | 0.112.3 (17 Jul 2026) | 1.22.0 (16 Dec 2026) | No advisory; model ids all active |

## What is the latest axe-core release, and what changed between the pinned version and it?

### Takeaway
The scanner is already on the latest axe-core (4.14.1, 16 Nov 2026); there is nothing to upgrade to. Every axe rule id the code names by string exists in the installed package, and the one rule that changed status (label-content-name-mismatch, on by default since 4.14.0) is already handled in the code.

### Cited Findings
- npm `latest` for axe-core is 4.14.1, published 2026-11-16; the `next` tag is `4.14.1-canary.a2d21d2` (17 Dec 2026). No 4.15 or 5.0 has been released. — [npm registry](https://registry.npmjs.org/axe-core)
- 4.14.1 is a bug-fix release. Two changes can add issues: meta-viewport-scale now reports invalid `user-scalable` and `maximum-scale` values (#5448), and absolute/fixed elements are placed correctly in the stacking grid (#5472, #5490), which can change color-contrast and target-size results in either direction. Also: target-size ignores a widget that is the only child of another widget (#5492); link-in-text-block ignores non-visible elements (#5444); aria-valid-attr-value no longer reviews aria-controls when the popup exists (#5408); empty-table-header passes headers in presentational tables (#5403); heading-order adds the previous heading as a related node (#5405). No deprecations or tag changes listed. — [axe-core releases](https://github.com/dequelabs/axe-core/releases)
- 4.14.0 (5 Oct 2026) enabled label-content-name-mismatch by default (#5421), added EN 301 549 v4 tags to target-size (#5361), made empty low-contrast text inputs "incomplete" for color-contrast (#5359), and made aria-allowed-attr report case-sensitive ARIA attributes with non-lowercase values (#5418). — [axe-core releases](https://github.com/dequelabs/axe-core/releases)
- 4.13.0 (5 Aug 2026) added Element Internals support (on by default, #5284), flags deprecated ARIA attributes as needs-review (#5246), and fixed color-contrast stacking-context bugs (#5214). — [axe-core releases](https://github.com/dequelabs/axe-core/releases)

### Inferences
- Local check against the installed package (`axe.getRules()`, 105 rules): every rule id named in `src/` is present — color-contrast, css-orientation-lock, image-alt, input-image-alt, role-img-alt, svg-img-alt, area-alt, link-name, meta-refresh, video-caption, no-autoplay-audio, p-as-heading, empty-heading, heading-order, page-has-heading-one, aria-hidden-focus, frame-tested. None of them is tagged `deprecated`.
- Rules tagged `deprecated` in 4.14.1 are aria-roledescription, audio-caption, duplicate-id, duplicate-id-active and landmark-complementary-is-top-level. The only string match in `src/` is `"aria-roledescription"` at `src/services/mobile/analyzeMobile.ts:386`, which reads as the ARIA attribute, not the rule id (not confirmed line by line).
- Rules tagged `experimental` in 4.14.1: css-orientation-lock, focus-order-semantics, hidden-content, p-as-heading, table-fake-caption, td-has-header. `src/services/render/renderPage.ts:4793` runs css-orientation-lock explicitly, which is still correct. `src/services/merge/mergeFindings.ts:266` names p-as-heading, which is experimental and so does not run in the default `axe.run()`; that entry only matters if the rule is turned on.
- The comment at `src/services/merge/mergeFindings.ts:25-27` says the WCAG-level tag set is closed. The installed package also carries `wcag2a-obsolete` (on the deprecated duplicate-id rules) and `EN-301-549v4` (on target-size). The whitelist at lines 29-33 still classifies correctly, because those rules are off by default or carry `wcag22aa`; only the comment is out of date.
- The comment at `src/services/render/renderPage.ts:4783` (label-content-name-mismatch on by default since 4.14.0, 5 Oct 2026) matches the release notes.
- Recommendation: no action on axe-core.

### Gaps
- The 4.13.0 and 4.14.0 changelogs were truncated on the releases page; the full bug-fix lists were not read.
- What the 4.14.1 canary builds (through 17 Dec 2026) contain was not read, so what the next release will change is unknown.
- Deque University help URLs: the code stores no such URL itself; it passes through axe's `helpUrl` (`src/services/scanPipeline.ts:276`, `src/services/merge/mergeFindings.ts:129`). Whether those URLs resolve was not tested.

## Latest Playwright release vs pinned: anything that affects rendering, emulation or the accessibility snapshot?

### Takeaway
Playwright is five minor versions behind (1.61.1 vs 1.66.1). No security advisory is filed against the pinned version, and nothing the scanner calls was removed, but three behaviour changes would alter scan output: the aria snapshot text (1.65, 1.66), the wait for non-inert elements before clicks (1.65), and iframe visibility (1.64).

### Cited Findings
- npm `latest` for playwright is 1.66.1, published 2026-12-17; 1.61.1 was published 2026-06-23. Intermediate: 1.62.0 (24 Jul), 1.63.0 (4 Sep), 1.64.0 (7 Oct), 1.65.0 (5 Nov), 1.66.0 (10 Dec). — [npm registry](https://registry.npmjs.org/playwright)
- Bundled Chromium: 1.62 → 151.0.7922.34, 1.63 → 153.0.8010.12, 1.64 → 156.0.8078.4, 1.65 → 158.0.8127.18, 1.66 → 160.0.8195.19. — [Playwright release notes](https://playwright.dev/docs/release-notes)
- 1.66: "Aria snapshots now include `[required]` for controls with native `required`"; accessible names of `<option>` and `<optgroup>` use the `label` attribute when present. — [Playwright release notes](https://playwright.dev/docs/release-notes)
- 1.65: text the browser does not render is removed from accessible names and aria snapshots; click, check, fill and clear wait for the element to be "not inert" and time out if it stays inert; proxy credentials answer only proxy challenges; cookie matching follows RFC 6265. — [Playwright release notes](https://playwright.dev/docs/release-notes)
- 1.64: elements inside an iframe that is not visible are treated as hidden by actions and `isVisible()`; `screen` is forwarded from device descriptors. — [Playwright release notes](https://playwright.dev/docs/release-notes)
- 1.63: adds `ariaSnapshotJSON()`; Ubuntu 20.04 no longer supported. 1.62: clipboard isolated from the OS in headless mode; WebP for `page.screenshot()`. — [Playwright release notes](https://playwright.dev/docs/release-notes)
- The release notes for 1.62–1.66 mention no change to `emulateMedia`, `addScriptTag` or `setViewportSize`. — [Playwright release notes](https://playwright.dev/docs/release-notes)

### Inferences
- `npm audit` reported nothing against playwright or playwright-core 1.61.1.
- What an upgrade changes for this scanner: (a) `page.locator("body").ariaSnapshot()` at `src/services/render/renderPage.ts:4234`, fed to the AI review at `src/services/contextExtraction/extractContext.ts:96`, would drop unrendered text and gain `[required]`, so the AI layer sees a tree closer to what a screen reader announces; (b) clicks in the interaction probe (`src/services/interaction/openAndMeasure.ts`) on inert elements would wait and time out instead of clicking, which can change timings and which dialogs get opened; (c) axe and the probes would run in Chromium 160 instead of the mid-2026 build.
- The Docker image is pinned to the same version (`backend/Dockerfile:29`, `mcr.microsoft.com/playwright:v1.61.1-jammy`), and `package.json` pins `playwright` and `@playwright/test` exactly, so an upgrade is three edits that must move together.
- Recommendation: optional upgrade to 1.66.1. The case for it is the six-month-old browser that opens arbitrary public pages, not a named advisory. Do it as its own change and re-run `test/fixtureDetection.test.ts` with a browser, because (a)–(c) can shift results.

### Gaps
- The Chromium version bundled with 1.61.1 was not read, so the exact browser-version gap is not stated.
- Whether any Chromium security fix between the two bundled builds matters for a headless scanner was not researched.
- The release notes page was read only for 1.62–1.66; patch-release notes (1.65.2, 1.66.1) were not read individually.

## Are there published security advisories against the pinned versions of direct dependencies?

### Takeaway
Yes. Four direct dependencies carry open advisories at the pinned versions: fastify 5.10.0 (seven), @fastify/static 8.3.0 (four), zod 3.25.76 (one) and sharp 0.33.5 (three, inherited from bundled libraries); vitest 4.1.10 has two that affect the dev machine only. Most of the fastify and @fastify/static advisories need a configuration this app does not appear to have, but two fastify ones touch settings it does use.

### Cited Findings
fastify (pinned 5.10.0; all fixed by 5.12.5 or later; latest 5.12.10):
- X-Forwarded-* spoofing under `trustProxy` hop-count, affects >=5.8.3 <5.12.1, CVSS 6.1. — [GHSA-3m5p-2c4r-xxw2](https://github.com/advisories/GHSA-3m5p-2c4r-xxw2)
- Schema validation bypass via root primitive coercion mismatch, <5.12.1, CVSS 5.4. — [GHSA-w2qp-rph6-63g4](https://github.com/advisories/GHSA-w2qp-rph6-63g4)
- Request body replacement via an async validation result collision, <5.12.2, CVSS 8.1; "Reaching the vulnerable path requires the route to use an `$async` request schema." — [GHSA-667r-xxjv-c9mm](https://github.com/advisories/GHSA-667r-xxjv-c9mm)
- Authentication bypass via malformed URLs reaching encapsulated not-found handlers, >=4.0.0 <5.12.2, CVSS 7.5; affects applications whose not-found handlers return protected data. — [GHSA-p68q-wchp-6fh7](https://github.com/advisories/GHSA-p68q-wchp-6fh7)
- Request validation bypass via skipped boolean false schemas, <5.12.2, CVSS 7.5. — [GHSA-hwr6-493r-vm6h](https://github.com/advisories/GHSA-hwr6-493r-vm6h)
- Header validation bypass via incomplete schema case normalization, <5.12.2, CVSS 7.5. — [GHSA-9q9j-q6p8-xq58](https://github.com/advisories/GHSA-9q9j-q6p8-xq58)
- Denial of service via unhandled exception on HTTP/2 trailer responses, <5.12.5, CVSS 5.9. — [GHSA-4mh8-r7rc-xpvc](https://github.com/advisories/GHSA-4mh8-r7rc-xpvc)
- find-my-way <=9.6.0 (fastify's router, pinned 9.6.0): "DDoS with HTTP2", CVSS 7.5. — [GHSA-c96f-x56v-gq3h](https://github.com/advisories/GHSA-c96f-x56v-gq3h)
- fast-uri 3.1.3 (transitive, used by fastify's schema stack): host confusion and SSRF-class parsing advisories, fixed across 3.1.5–3.1.9, CVSS up to 7.5. — [GHSA-v2hh-gcrm-f6hx](https://github.com/advisories/GHSA-v2hh-gcrm-f6hx), [GHSA-f65p-4m7j-42xc](https://github.com/advisories/GHSA-f65p-4m7j-42xc)

@fastify/static (pinned 8.3.0; latest 11.0.0, a major):
- Route guard bypass via path traversal, <=10.1.0, CVSS 7.5, patched in 10.1.1; workaround: "Do not use route-based middlewares or guards to protect files served by `@fastify/static`." — [GHSA-83w8-p2f5-377r](https://github.com/advisories/GHSA-83w8-p2f5-377r)
- Authorization bypass via non-canonical URL paths, <=10.1.1, CVSS 5.3. — [GHSA-8pvw-jcv7-9cmj](https://github.com/advisories/GHSA-8pvw-jcv7-9cmj)
- Route guard bypass via encoded path separators, >=8.0.0 <=9.1.0, CVSS 5.9. — [GHSA-x428-ghpx-8j92](https://github.com/advisories/GHSA-x428-ghpx-8j92)
- Path traversal in directory listing, >=8.0.0 <=9.1.0, CVSS 5.3. — [GHSA-pr96-94w5-mx2h](https://github.com/advisories/GHSA-pr96-94w5-mx2h)
- Its transitive glob 11.1.0, minimatch 10.2.5 and brace-expansion 5.0.7 also carry advisories (DoS on pattern expansion); npm lists @fastify/static 11.0.0 as the fix for glob and minimatch. — [GHSA-mh99-v99m-4gvg](https://github.com/advisories/GHSA-mh99-v99m-4gvg), [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4)

zod (pinned 3.25.76):
- "Zod can exhaust memory while validating oversized constrained collections", CVE-2023-54404, published 2026-10-01, high (CVSS 7.5), affects `< 4.6.6`, first patched 4.6.6. The description: an attacker submits "a large array to an application using an array schema without a length constraint"; every failing element accumulates an issue with no cap. — [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)

sharp (pinned 0.33.5):
- Inherited libvips vulnerabilities (CVE-2026-33327, -33328, -35590, -35591), fixed in 0.35.0. — [GHSA-f88m-g3jw-g9cj](https://github.com/advisories/GHSA-f88m-g3jw-g9cj)
- libheif vulnerabilities, fixed in 0.35.4. — [GHSA-rgj7-g3m4-5g8c](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c)
- librsvg CVE-2026-96889, fixed in 0.35.5. — [GHSA-wq5f-xc86-pv6w](https://github.com/advisories/GHSA-wq5f-xc86-pv6w)

vitest (pinned 4.1.10, dev dependency):
- Path traversal / arbitrary file read via @vitest/mocker redirect mock, fixed 4.1.11; code injection via unauthenticated manual mock registration, fixed 4.1.12. — [GHSA-82fw-gwwq-j7x9](https://github.com/advisories/GHSA-82fw-gwwq-j7x9), [GHSA-qxg6-89mg-rqv8](https://github.com/advisories/GHSA-qxg6-89mg-rqv8)
- vite 8.1.5 (transitive via vitest): dev-server advisories including remote code execution on a network-exposed dev server, fixed 8.1.7. — [GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)

### Inferences
- **fastify → upgrade to 5.12.10** (inside the `^5.1.0` range; a lockfile update, no `package.json` edit). What it changes here: `src/app.ts:45` sets `trustProxy: 1`, the hop-count mode GHSA-3m5p-2c4r-xxw2 names, and the rate limiter keys visitors by that address (`src/app.ts:69-74`), so a spoofed X-Forwarded-For may defeat per-visitor rate limits on the scan and chat routes. The `$async`, not-found-handler and HTTP/2 advisories look unreachable: a grep of `src/app.ts` and `src/routes` found no `$async` schema, no `setNotFoundHandler`, and no `http2` option. The upgrade also pulls patched find-my-way and fast-uri if the lockfile is refreshed.
- **@fastify/static → upgrade to 11.0.0** (major; `package.json` line 42 and the registration at `src/app.ts:82-85`). The advisories are bypasses of route guards placed in front of static files and of directory listing. The registration uses only `root` and `prefix: "/"` (no `list`), and no guard on a static path was found, so the practical exposure is low. One page is meant to be private: `backend/public/barrier-ledger.html` is served as a plain static file, and its protection is the `ADMIN_TOKEN` on the API it calls, not a guard on the file, so these bypasses do not open it further. The upgrade also clears the glob/minimatch/brace-expansion findings. Three majors are crossed (8 → 11); their breaking changes were not read.
- **zod → no patched 3.x exists per the advisory.** Request bodies are capped at 1 MiB (`src/app.ts:45`) and 8 MiB on `POST /api/scans` (`src/routes/history.ts:57`), which bounds the number of array elements an attacker can send. Cheaper mitigation than a zod 4 migration: add `.max(n)` to array schemas on request bodies in `src/routes/*.ts` (44 lines there use `z.array`, `z.record`, or `.max(`; which arrays lack a cap was not enumerated).
- **sharp → upgrade to 0.35.6 is the fix, but exposure is low.** Every `sharp()` call found takes pixels the scanner's own browser produced: `src/services/render/renderPage.ts:1532-1533` (a Playwright JPEG screenshot), `src/services/render/cropThumbnail.ts:144,273` (the full-page screenshot), and `src/services/render/downscalePreview.ts:13` (a base64 JPEG). None decodes HEIF or SVG from a remote site. The origin of the base64 input in `downscalePreview.ts` was not traced.
- **vitest → 4.1.12** (inside `^4.1.10`). Dev and CI only; it changes nothing in scan results.
- **pdfjs-dist 4.10.38, html-validate 11.5.6, @anthropic-ai/sdk 0.112.3, playwright 1.61.1, @fastify/helmet 12.0.1, @fastify/cors 10.1.0, @fastify/rate-limit 10.3.0, @fastify/sensible 6.0.4, pino 9.14.0, dotenv 17.4.2: `npm audit` reported nothing.** No action on security grounds.
- cross-spawn (critical, Windows command injection), nanoid, semver, source-map-js and fast-copy are transitive and fixable in range; the cross-spawn ones apply to Windows only, and the service runs on Linux.

### Gaps
- `npm audit` is the only advisory source used; the GitHub advisory text was read for four advisories (zod, one @fastify/static, two fastify) and the rest are cited by title, range and score from the audit output.
- Breaking changes in @fastify/static 9, 10 and 11, sharp 0.34/0.35 and zod 4 were not read, so the cost of each major upgrade is unknown.
- Whether Railway's edge strips or overwrites X-Forwarded-For (which would blunt GHSA-3m5p-2c4r-xxw2) was not checked.
- The zod advisory carries a 2023 CVE number but a 1 Oct 2026 publication date; the reason was not investigated.

## Which Claude model ids does the code use, and are any deprecated or scheduled for retirement?

### Takeaway
The code uses three model ids — `claude-sonnet-5`, `claude-opus-5-5` and `claude-opus-4-8` — and all three are listed as Active, with no retirement before mid-2027. No change is required.

### Cited Findings
- `claude-sonnet-5`: Active, tentative retirement "Not sooner than June 30, 2027". — [Model deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations)
- `claude-opus-5-5`: Active, "Not sooner than September 22, 2027". — [Model deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations)
- `claude-opus-4-8`: Active, "Not sooner than May 28, 2027". — [Model deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations)
- `claude-sonnet-5-5` is also Active ("Not sooner than September 28, 2027") and is the replacement Anthropic names for retired Sonnet models. — [Model deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations)
- Most recent deprecation: Claude Opus 4.5 (`claude-opus-4-5-20251101`), announced 23 Nov 2026, retiring 22 Jan 2027, replacement `claude-opus-5-5`. Claude Sonnet 4.5 was retired on 30 Nov 2026. Neither id is in the code. — [Model deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations)
- `temperature`, `top_p` and `top_k` are removed in API version `2026-10-21` (400 error); earlier API versions reject non-default values on Claude 4.7 and later models. — [Model deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations)
- The `server-side-fallback-2026-06-01` beta header is still documented. — [Refusals and fallback](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback)
- @anthropic-ai/sdk latest is 1.22.0 (16 Dec 2026); pinned 0.112.3 (17 Jul 2026). — [npm registry](https://registry.npmjs.org/@anthropic-ai/sdk)

### Inferences
- Where the ids are: `src/services/aiReview/claudeClient.ts:14` (`CLAUDE_MODEL = "claude-sonnet-5"`, used by the AI review, alt-text and code-fix suggestions, studio chat and inquiry); `src/routes/chat.ts:31` and `src/routes/cookieChat.ts:25` (`claude-opus-5-5`); `src/routes/chat.ts:299` and `src/routes/cookieChat.ts:115` (fallback `claude-opus-4-8`).
- No Anthropic call in `src/` passes `temperature`, `top_p` or `top_k`. The one `temperature` in the tree (`src/services/plainLanguage/localModel.ts:85`) goes to the self-hosted model, not the Claude API, so the parameter removal does not affect it.
- Recommendation: no action. Moving `CLAUDE_MODEL` to `claude-sonnet-5-5` is optional and would change AI-review output, so it needs its own evaluation; nothing forces it before June 2027.
- The SDK jumped a major (0.x → 1.x). Nothing found requires it; no advisory is filed against 0.112.3.

### Gaps
- What changed between @anthropic-ai/sdk 0.112.3 and 1.22.0 was not read (breaking changes, default API version).
- Whether `claude-sonnet-5-5` produces better or different review findings than `claude-sonnet-5` for this prompt was not researched.

## Any change in ACT Rules or the W3C's WCAG 2.2 documents since November 2026 that changes how an automated check should be scored?

### Takeaway
None found. No WCAG 2.2 erratum is dated after 17 August 2026, the W3C WAI news feed shows no standards item for November or December 2026, and no ACT rule approval or deprecation in that period turned up.

### Cited Findings
- WCAG 2.2's current publication is still the 5 October 2023 Recommendation. All 2026 errata are dated 2026-08-17 and are editorial (wording of "single pointer" and "process" definitions, 1.4.13 exception phrasing, expanded success-criterion names). No erratum is dated after October 2026; the page itself was last modified 3 Dec 2026. — [WCAG 2.2 errata](https://www.w3.org/WAI/WCAG22/errata/)
- The Techniques "about" page reads "Updated 04 October 2026" and carries no itemised change log; it points to the GitHub history for details. — [About WCAG 2.2 Techniques](https://www.w3.org/WAI/WCAG22/Techniques/about)
- The only WAI news item dated October–December 2026 on the first news page is a 10 Nov 2026 blog post about authoring tools; none concerns WCAG 2.2, Techniques, Understanding documents, ACT Rules or EN 301 549. — [W3C WAI news](https://www.w3.org/WAI/news/)
- ACT Rules Format 1.1 became a W3C Recommendation on 5 February 2026. — [W3C WAI news, 5 Feb 2026](https://www.w3.org/WAI/news/2026-02-05/act-rules-11)
- The ACT rules listing marks three rules as deprecated — Image filename is accessible name for image (`9eb3f6`), ARIA required ID references exist (`in6db8`), HTML page lang and xml:lang attributes have matching values (`5b7ae0`) — without dates. — [ACT Rules listing](https://www.w3.org/WAI/standards-guidelines/act/rules/)
- The ACT Rules Community Group's 2026 activity lists pull requests aligning rules with ARIA 1.3 (for example the "context role" rule `ff89c9`) and a change to the 2.4.6 heading rule. — [ACT-R CG activity 2026](https://www.w3.org/groups/cg/act-r/activity/2026/)

### Inferences
- Nothing here changes scoring in `src/services/merge/scoring.ts`: the August errata are editorial and predate November, and no normative text of a success criterion changed.
- axe-core maps its rules to ACT rules through the `ACT` tag; since axe has had no release after 16 Nov 2026, any ACT rule edit since then has not reached the scanner's engine anyway.
- Recommendation: no action.

### Gaps
- Only the first page of the WAI news listing was read; a December 2026 item on a later page would have been missed, though the listing is newest-first.
- The ACT rules listing gave no modification dates, so "no change since November 2026" for individual ACT rules is not confirmed, only not found. The ACT-R activity page was seen as a search summary, not read in full.
- The WCAG GitHub commit log for Understanding and Techniques documents after 4 October 2026 was not read.
- EN 301 549 v4 status (referenced at `src/services/merge/scoring.ts:86`, "checked 19 November 2026") was outside this assignment and not rechecked.
