# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

There is no root package: each of `backend/`, `widget-business/`, `widget/` and `accessible-web-design/` has its own `package.json` and lockfile, and commands run from inside that directory. Node 24 (`backend` declares `engines >=24`; CI uses 24). Node is not on the shell's PATH here: the local runtime is `.tools/node/bin/` (gitignored), which also holds `npm`, `npx` and `railway`. `.claude/launch.json` starts the dev servers through it: `backend` (:8787), `widget-business` (:5174), `widget` (:5173), `accessible-web-design` (:5175).

```bash
# backend/
npm run dev                         # tsx watch src/server.ts, API on :8787
npx tsc --noEmit                    # CI runs types first
npm test                            # vitest run (~60 files in test/)
npx vitest run test/scoring.test.ts # one file; add -t "name" for one test
npm run build                       # tsc to dist/
npm run build:widget-business       # builds ../widget-business into public/ for the local dev server (gitignored; the Docker image builds its own)
node dist/cli.js https://example.com   # the a11y-scan CLI (docs/CLI.md: exit 0 ok, 1 threshold missed, 2 scan failed); takes several URLs, --urls, --sitemap; writes --json --sarif --junit --csv --markdown --manual-checks
node dist/mcp.js                       # a11y-scan-mcp, the scanner as an MCP stdio server (docs/MCP.md); stdout is protocol only
# The scanner as a Claude Code skill: .claude-plugin/marketplace.json + plugins/a11y-scan/ (docs/SKILL.md).
# Two skills in it: a11y-scan (scan and fix) and accessibility-audit (scan, the manual checks, the report).
# Its scan.sh clones main and runs backend/dist/cli.js, so a CLI option or exit-code change must be reflected in both SKILL.md files.

# widget-business/
npx vite                            # dev harness on :5174
npx tsc -b && npm test              # types, then vitest
npm run check:reflow                # every fixture state at 320/375px in en/de/es/fr (needs Playwright chromium); see the font note under Working rules
npm run lint:css                    # undefined var(--x), and that global.css is in the organiser's form
node scripts/organise-css.mjs       # rewrite global.css into that form after any CSS change
node scripts/check-styles.mjs       # dead selectors and unstyled classes

# accessible-web-design/  (the public marketing site)
npm run check                       # strict per-locale build, axe on each locale, pseudolocale expansion check
```

CI (`.github/workflows/`) runs only for the package whose path changed: backend is tsc, test, build, then a CLI smoke test from outside the repo; widget is `tsc -b`, test, `check:reflow`, `lint:css`; site is `npm run check`.

**Working on the widget without a backend:** open the dev harness with `?fixture` (stops at the form) or a named state: `?fixture=report`, `?fixture=error`, `?fixture=blocked`, plus `&audience=professional`, `&scope=site`, `&at=<section id>`. `dev-fixture.js` stubs `fetch` for `/api/scan` and `/api/audit`. Copy `backend/node_modules/axe-core/axe.min.js` to `widget-business/axe.dev.js` to axe-scan the rendered widget in place.

`backend/.env` (gitignored) takes `ANTHROPIC_API_KEY`; without it scans still run and the report says the AI layer was skipped. Optional features (mail via `MAIL_API_KEY`, storage via `DB_PATH`) follow the same contract: absent means the feature reports itself as not set up, never a silent failure. All env is validated in `backend/src/config/env.ts`. The self-hosted plain-language model (`LOCAL_LLM_URL`) and the assistive-technology pilot (open to anyone once storage or mail is set up, Report a barrier inside the widget, `widget-business/src/components/BarrierReport.tsx`; `backend/public/pilot.html` only sends old links on) follow the same contract; see `docs/PLAIN-LANGUAGE-AND-PILOT.md`.

## Architecture

**Three deployables, one service.** `backend/` is a Fastify server that renders pages in Playwright Chromium and returns a JSON report. It also serves the embeddable widgets as static files from `backend/public/`. Both widgets are Vite library builds to one self-contained IIFE (React bundled in) that mounts into a shadow root, so host-page CSS cannot leak in. Styles are imported `?inline` and injected into the shadow root (`src/utils/shadowMount.ts`). `@font-face` is ignored inside a shadow root, so `src/index.tsx` declares the fonts at document level, served from `backend/public/fonts/`. Several fonts there are trial files (Jokker, Serrif, Saans, Panell, PP Telegraf, PP Lettra Mono): check their licences before a public launch.

- `widget-business/` is the product: the plain-language owner's report, with a professional audience toggle over the same scan. Almost all UI work happens here. Its stylesheet is `src/styles/global.css`.
- `widget/` is the older technical widget. It has no tests or CI.
- `accessible-web-design/` is the public site, built once per locale by `i18n/build.mjs`.
- `barrierfreeweb/` is the BarrierFreeWeb studio site. `node build.mjs` writes the HTML beside it; the copy lives in `build.mjs`, the look in `styles.css`. The generated pages are committed, so rebuild in the same change as any copy edit. `barrierfreeweb-sheet/` is a variant built the same way.
- `backend/public/barrierfreeweb/` is a newer, hand-written version of the studio site (home with the request form, the chat and the statements, services, accessibility, about, newsletters), `styles.css` and `app.js` beside the HTML, served at `/barrierfreeweb/`. No build script: edit the files in place. `barrierfreeweb-scan/`, `barrierfreeweb-jokker/` and `barrierfreeweb-scan-full-bleed/` beside it are restyled copies, each served at its folder's name; an edit to one does not reach the others. The team in every copy and in the chat facts (`FACTS` in each `app.js`, `STUDIO_FACTS` on the server) is Ernest A. Bryant III, Irina Morozova and Polina Vasilieva.
- The studio site's home-page chat posts to `POST /api/studio-chat` (`routes/studioChat.ts`, `services/studioChat/studioChat.ts`) where the page has no `sample` capability, first on its own origin, then on the chat section's `data-api-base`. The server holds the studio's facts (the same text as `FACTS` in `app.js`; change both or neither), stores nothing, and answers 503 `not_configured` without `ANTHROPIC_API_KEY`.
- In `barrierfreeweb-scan-full-bleed/` a link to the scanner opens it in a modal `<dialog>` holding an iframe of `../demo.html` (same origin, since the scanner sends `frame-ancestors 'self'`); focus returns to the link on close. The home page's floating notes (`.helper`) are `aria-hidden`, take no pointer events, and are placed by a guard in `app.js` that keeps 24px clear of every word and control; the footer's Pause motion button (`data-motion-toggle`, kept in `localStorage` as `bfw-motion`) stops their drift (WCAG 2.2.2).
- `backend/public/barrierfreeweb-longform/` is a separate studio site, not a restyle of the copies above: five hand-written pages (home, services, accessibility, about, newsletters) with `styles.css` and `app.js`, served at `/barrierfreeweb-longform/`. Each page is a full-height colour block of large type, a small nav over a title line that stays at the top (it scrolls away under 672px), then one text column with a list at the right that stays in view. The words are the Drive copy document's, unedited; the team and Background lines are the ones the other copies carry. No form and no chat: every request button is a `mailto:` to the studio address. `app.js` only switches the header's colours while it is over the colour block.
- The light or dark choice on the studio sites is restored by `theme.js` in each page's head, from `localStorage` `bfw-theme`. The service sends `script-src 'self'`: no page script may be inline.
- **`demo.html` loads the spark bundle**, not `widget-business.js`: the scanner page is the widget source built with `spark.css` (`npm run build:widget-spark` in `backend/`, dev server `widget-business-spark` :5196). `/demo-spark.html`, its old address, redirects there (`app.ts`). Every other page that embeds the widget, and client embeds, still load `widget-business.js` with `global.css`.
- **Demo copies of the scanner**, each the same widget source built with its own stylesheet in place of `global.css` and served beside `demo.html`. All are built in `backend/Dockerfile`'s widget stage and gitignored:

  | Page | Build (in `backend/`) | Stylesheet | Dev server |
  |---|---|---|---|
  | `demo-chat-app.html` | `npm run build:widget-chat-app` | `chat-app.css` | — |
  | `demo-sheet.html` | `npm run build:widget-sheet` | `sheet.css` | `widget-business-sheet` :5198 |
  | `demo-studio.html` | `npm run build:widget-studio` | `studio.css` | `widget-business-studio` :5199 |
  
  The chat-app mode (`import.meta.env.MODE === "chat-app"`, a build-time constant) renders its own markup in `ScanChat` (classes `g-*`); the sheet and studio modes draw carets as arrows in `Icon.tsx`; spark changes no TSX. `spark.css` (behind `demo.html`) opens with `@import "./global.css"` and its rules follow, so they win over the product's zero-specificity rules on one class. The demo stylesheets are hand-written, not organised by the script, and carry no comments.
- `backend/public/chat-demo.html` (with `chat-demo.js`) is a plain chat page with no widget that talks to `/api/chat`, `/api/scan` and `/api/audit` itself. The script is its own file because of `script-src 'self'`.

**The scan pipeline** is `scanUrlToReport` in `backend/src/services/scanPipeline.ts`, called by `POST /api/scan` and by the CLI (`src/cli.ts`). The steps:

1. `assertSafeUrl` (SSRF guard).
2. `render/renderPage.ts` renders at desktop and phone width and runs axe-core. It collects the raw signals every probe needs, such as tab walk, bounding boxes, consent banner and frames, in one page visit.
3. Each `services/<probe>/analyze*.ts` exports a pure `evaluate*` function over those signals. That is why probes are unit-tested without a browser.
4. The optional AI review runs in `aiReview/`.
5. `merge/mergeFindings.ts` merges and filters. Axe, probe and AI findings are fingerprinted and merged, so one fault gives one card and a measured finding beats an AI one. Speculative or contradicted claims are dropped in code.
6. `merge/scoring.ts` scores only provable WCAG A/AA findings. `conformance/` builds the criterion table, with criterion text per language.
7. Thumbnails are cropped last. A second, capped browser visit pictures the findings the render pass could not.

**The overlay note is not a finding.** `services/overlay/analyzeOverlay.ts` names a third-party accessibility overlay on the page (accessiBe, UserWay and others) from the script the page loads and the widget element that script builds. The result is a statement on `meta.overlays` (and `SiteAudit.overlays` for a crawl): no severity, no criterion, no fix, and the score, the counts and the conformance table never see it. It says the findings were measured with the overlay running only when the widget element was in the document; UserWay's loader, for one, does not start for the scanner's user agent. A vendor joins the table only after its script address and its widget element were read on its own documentation or its own site, and its row says which.

**Linked documents are counted, and never scored.** `services/documents/inventoryDocuments.ts` lists the PDFs and Word, Excel and PowerPoint files a page links to (pure, from `pageLinks`), on the report's `documents` field and `SiteAudit.documents` for a crawl. A page scan opens the first two same-origin PDFs (`linkedDocuments.ts`, 12 s for both, each address and redirect through `assertSafeUrl`); a site audit opens none, and the timings behind that are beside `AUDIT_BUDGET_MS` in `routes/audit.ts`. What is found in a linked PDF stays on its inventory entry: never in `findings`, the summary or the score. The reader sees up to three `undecidedChecks` rows (`pdf-linked-not-checked`, `pdf-linked-faults`, `office-linked-not-checked`), worded in the widget by rule id.

**The manual checks are written for the page, and never scored**. `services/manualChecks/buildManualChecks.ts` is a pure function over the render's signals that returns the report's `manualChecks`: tests a person makes by hand, each naming the page's own elements (selector, label, detail), with numbered steps, the WCAG criteria (names and levels taken from `wcagCriteria.ts` and `wcag22Readiness.ts`; an unknown number throws) and what a pass and a fail look like. A check exists only when the scan saw what it tests: forms give `form-labels`, `form-errors`, `form-keyboard`; video and audio give `media-captions`, `media-audio-description`, `media-transcript`; `domSignals.dialogs` and `domSignals.widgets` (collected in `renderPage.ts`: tabs, menus, carousels, disclosures, comboboxes, sliders, dialog triggers, six of a kind at most) give `dialog-keyboard` and `widget-*`; images give `image-alt-quality` and `image-decorative`. `keyboard-order`, `focus-visible`, `zoom-reflow` and `screen-reader` are about the page as a whole. The order is `MANUAL_CHECK_ORDER`. They are not findings and not `undecidedChecks` (which are checks the engine ran and could not settle): the score, the counts and the conformance table never see them, and an element the report already states a fault for is left out. `siteManualChecks.ts` rolls them up for `SiteAudit.manualChecks`, one row per kind with the pages it applies to and the steps written for the page with the most to test. `manualChecksMarkdown.ts` is the `--manual-checks <file>` document; `--markdown` and the MCP digest name them (`manualChecks: true` on `scan_page` gives them in full). In the widget they are the section `handchecks` (`components/HandChecks.tsx`, nav label Checks by hand, on screen in both readings, after the designer-and-developer list and at the end of a site audit; in the chat it is a button under the score that opens the section; in the spark build that button is a drawer holding the checks in place, and the spark chat offers no separate section: `chatSections` in `ScanChat.tsx`), with no line under its title, set with that list's `a11y-undecided-*` classes plus `a11y-hand-steps`, `a11y-hand-targets` and `a11y-hand-pages` for the lists in an opened row, with a CSV export. An opened row shows what the scan saw, what to have ready, where to look, the steps and what passes and fails; the check's `why` and the criteria's names and levels are not on screen (the row's head gives the numbers; the CSV, the Markdown document and the assistant's digest carry the rest). `reportDigest.ts` gives them to the assistant as `checksToDoByHand` and `show_section` knows the key. The check's sentences are written on the server in English and follow `docs/AUDIT-COPY.md` (a test holds them to it); only the labels round them are translated. The existing signed-in Manual checks block under the legal standard (`ManualChecks.tsx`, recorded verdicts per criterion) is a different thing and is unchanged. Fixtures: `qa-manual-checks.html` (a form, images and components, no media) and `qa-manual-checks-media.html` (media only), read by `test/manualChecksFixture.test.ts`; the dev fixture's `manualChecks` are generated from the builder and `test/manualChecksDevFixture.test.ts` holds them to it, so after a change to its words run that test with `REGEN_WRITE=1` and commit `widget-business/dev-fixture.js`.

Concurrency is bounded by `render/browserPool.ts` (`MAX_CONCURRENT_RENDERS`, default 2, deliberately low because of container memory). Progress streams over `GET /api/scan/progress/:id`, keyed by a client-chosen `progressId`. `POST /api/audit` crawls a site (`crawl/`) and aggregates per-page reports; its candidates are the entry page's links plus the site's sitemap, less what robots.txt disallows (`crawl/sitemap.ts`, pure parsers and one guarded fetcher). `routes/chat.ts` is the report-scoped assistant. `routes/inquiry.ts` is the BarrierFreeWeb studio site's request form: an AI assistant asks up to three questions and the request is mailed to `CONTACT_TO`, never to an address the caller supplies. `backend/public/barrier-ledger.html` (with `barrier-ledger.js`) is the operator's private view of the Report a barrier reports: it reads `GET /api/pilot/reports` with `ADMIN_TOKEN`, shows each person's words beside the model's draft, and saves a signed Caught, Missed or Can't tell mark per report (`pilot_checks`, append-only). It is a plain page in the widget's look, not part of the widget bundle, and must never be linked from a public page.

**`buildApp()` in `src/app.ts` is separate from `server.ts`** so route tests `inject()` requests with no port or browser. Storage (`src/storage/`) is `node:sqlite` and opt-in: every route works without a database. `GET /api/storage` reports whether `DB_PATH` is durable.

**Fixture detection tests.** `backend/test/fixtureDetection.test.ts` scans `backend/public/qa-*.html` over `file://`. Each fixture holds known defects beside sections built to be correct, and several exist to prove a silence. A new probe needs one of these, not only unit tests.

**Widget internals.** `App.tsx` owns the scan flow and report state. `src/api/` holds the scan and chat clients. Reader-facing copy lives in `src/lib/strings.ts` with `strings.{de,es,fr}.ts` beside it, and WCAG plain-language text in `wcagPlain*.ts`. The language is a module-level value in `lib/i18n.ts`, read at render time, not React context; English is the fallback for any missing key. Tests in `widget-business/test/` enforce voice and honesty rules on that copy (`voice.test.ts`, `voice.de.test.ts`, `chatHonesty.test.ts`, `researchLines.test.ts`). A copy change that trips them is usually the copy's fault. `ACCESSIBILITY.md` is the widget's own audit against WCAG.

Comments in the backend and the components record what was measured and why a value is what it is. Read them before changing a number such as a timeout, a limit, or a concurrency value.

## The stylesheet

`widget-business/src/styles/global.css` is one file in which **the later rule wins and nothing else decides**. Every selector is wrapped in `:where()`, so every rule has specificity zero.

- **To change how something looks, edit its rule where it stands**, or add a rule after the last rule for the same selector (or at the end of the file), then run `node scripts/organise-css.mjs` from `widget-business/` and commit what it writes. Never out-rank a rule with a stronger selector, a repeated class, `[class][class]`, a `:not(.a11y-x1)` chain or `!important`.
- **`scripts/organise-css.mjs`** takes rules in any style, sorts them by the order the browser already lets them win, strips specificity padding, wraps each selector in `:where()`, deletes declarations a later rule with the same or a broader selector overrides, drops rules for classes no source file names, and groups rules into eleven sections. Its `--check` flag is part of `npm run lint:css`, so CI fails on a file that is not in its form.
- **A merge conflict in `global.css`**: keep either side whole, add the other side's new rules at the end, run the script.
- **Checking a change to the script itself**: compare computed styles of every element and pseudo-element before and after on the live DOM (light and dark, every disclosure opened) in the report, professional, site-audit, error, blocked, form and chat fixtures at 1440, 900 and 375px.
- No stylesheet carries history or design-source comments. Git holds the history.

## Working rules

- **Sizes, spacing and colour are tokens.** Type sizes are `--fs-16`, `--fs-22`, `--fs-26` (named for their desktop values; they step with the window width), spacing is `--cds-spacing-01`…`-13`, layout gutters `--cds-grid-gutter` and `--cds-grid-gutter-narrow`. Viewport breakpoints are 672px, 1056px and 1312px.
- **Dark mode rules are scoped on `.a11y-widget-biz`, never `:root`** (inside the shadow root `:root` matches nothing), written twice: `@media (prefers-color-scheme: dark) { .a11y-widget-biz:not([data-theme="light"]) … }` and `.a11y-widget-biz[data-theme="dark"] …`. Every text pair is 4.5:1 or better (3:1 for large type and control edges) in light and dark; measure before changing a fill.
- **Every `:hover` rule sits inside `@media (hover: hover)`**; `lint:css` fails on a hover rule that adds an underline. Keyboard focus is always visible, and a control keeps a transparent outline for forced colours. Motion runs only under `prefers-reduced-motion: no-preference`; anything that moves past five seconds has a way to stop it.
- **Phones**: under 672px controls are at least 44px (36px for small buttons), no text under 16px in the scanner, no sideways scroll at 320px. The scanner page (`spark.css`) draws the phone layout at 85%: `--ui-fit` is 0.85 there and 1 everywhere else (set in `global.css`), and `zoom` takes it. A size that must not shrink with the layout divides by it: `calc(44px / var(--ui-fit))` for a control, `calc(16px / var(--ui-fit))` for text at its floor, `max(calc(16px / var(--ui-fit)), 17px)` for text that may shrink as far as the floor. A new control or small type size written as a plain `px` value comes out 15% smaller on a phone.
- **Copy**: titles name what is under them in plain words, no slogans, no figure of speech, no padding, no "someone"; no line under a section title that repeats it. Tests in `widget-business/test/` enforce voice rules; English takes the spaced en dash, never an em dash.
- **Reflow check font**: `npm run check:reflow` passes falsely with the sandbox's narrow fallback font. Run it with a wide default (a fontconfig file that prepends `DejaVu Sans`) via `FONTCONFIG_FILE=… CI=true npm run check:reflow`.
- **No source of a look is named** in code, comments, commit messages or this file.

## Shipping
- Merging to `main` deploys the Railway service: `backend/Dockerfile` built from the repository root (`railway.json`, Railway's root directory empty). **The image builds the widget bundles itself; `backend/public/widget-business*.js` are gitignored and never committed.** Build one locally only to serve it from the dev backend (`cd backend && npm run build:widget-business`). `/healthz` reports the deployed `commit` and a `widgetBundle` fingerprint; check it before concluding a deploy did not happen.

## Not in this repository
- **Culture Atlas** is a separate project in `~/culture-atlas`. Nothing of it is tracked here. Sessions for this repository go in their own worktree, not the shared checkout, so they do not overwrite each other's work.
