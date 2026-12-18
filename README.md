# Accessibility Scan

Accessibility Scan tests a page or a whole site in a real browser at desktop and phone width and maps the results to WCAG 2.1 AA. A report gives a score, findings in plain language, a screenshot of each problem, and a screen-reader walkthrough of the page.

- **Demo:** https://a11y-checker-v2-production.up.railway.app/demo.html
- **Claude Code plugin:** `/plugin marketplace add vasspolina/Accessibility-Scan`, then `/plugin install a11y-scan@accessibility-scan`. Claude can scan any page, `localhost` included, fix what it finds and scan again, or run a full audit and walk you through the manual checks ([docs/SKILL.md](docs/SKILL.md)).

## What a scan checks

Each scan renders the page in headless Chromium and runs four layers:

- **axe-core rules**, including the results axe marks as undecided (text over an image, video it cannot play). These are reported as decisions for a person, with the role that should make them.
- **Deterministic probes** for what axe cannot see: keyboard navigation (shadow-DOM aware), focus-indicator contrast, dialog behavior, forced colors, reduced motion, 200% text resize, reflow at 320px in phone emulation, tap-target size and spacing, sticky and fixed overlays, reading order, typography, markup validity, and consent banners in nine languages.
- **An optional AI review** that reads the page as a visitor would, with an age-inclusive lens. Low-confidence claims are dropped, and where a deterministic rule found the same issue, the measured finding is kept.
- **Manual checks** generated from the page's own forms, media and controls, with numbered steps, the WCAG criterion, and pass and fail criteria. They are not scored.

The score counts only findings tied to WCAG A or AA. Design notes, dark patterns and AAA advice are reported without affecting it, and the report states that a score is not a conformance claim.

## Widgets

Both widgets load with a script tag and render into a shadow root, so host-page styles do not leak in.

- **`widget-business/`** is for site owners: plain language, findings grouped by POUR principle and priority, routing by fix type (code, content, design, document), a printable report, an accessibility statement generator, and a VPAT/ACR draft. A toggle switches to a professional view with rule IDs, WCAG and EN 301 549 references, selectors and markup.
- **`widget/`** is the technical view: rule IDs, selectors and WCAG numbers.

```html
<div id="a11y-widget-business-root" data-api-base="https://your-backend"></div>
<script src="https://your-backend/widget-business.js" defer></script>
```

Optional `data-cta-text` and `data-cta-href` attributes add a call-to-action link to the end of a report.

## Run locally

Requires Node 20 or later. The backend uses Fastify, Playwright and axe-core; the widgets use Vite, React and TypeScript.

```bash
cd backend && npm install && npm run dev        # API on :8787
cd widget-business && npm install && npx vite   # dev harness on :5174
```

Set `ANTHROPIC_API_KEY` in `backend/.env` to enable the AI review. Without it, scans still run and the report notes that the AI layer was skipped.

To work on the widgets without a backend, open the dev harness with `?fixture` in the URL. It serves sample reports for every state.

## Tests

```bash
cd backend && npx vitest run
cd widget-business && npx vitest run
```

The fixture suite scans `backend/public/qa-*.html`: pages with known defects alongside sections built correctly, so the suite catches both missed issues and false positives.

## Deploy

The app runs as one Railway service built from `backend/Dockerfile`, with the repository root as the build context ([railway.json](railway.json)). Merging to `main` deploys. The Docker build compiles `widget-business` and serves it as `public/widget-business.js`, so the bundle is not committed. To serve it from a local backend, run `npm run build:widget-business` in `backend/`.

`/healthz` reports the deployed commit and a fingerprint of the widget bundle being served.

## Accessibility of the tool

[widget-business/ACCESSIBILITY.md](widget-business/ACCESSIBILITY.md) records the widget's own audit: per-criterion results with evidence, how each was verified, and what still needs testing with a screen reader.

## License

EUPL-1.2, see [`LICENSE`](LICENSE). Files covered by other licenses are listed in [`NOTICE.md`](NOTICE.md).
