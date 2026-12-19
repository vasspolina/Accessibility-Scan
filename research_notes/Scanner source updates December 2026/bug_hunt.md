# Scanner bug hunt, 18 December 2026

Scope: the scan pipeline, the SSRF guard, the pure `evaluate*` probes, merge and scoring, the conformance tables, the CLI, the MCP server, the crawl (sitemap, robots), linked documents and the manual checks. Nothing under `backend/src` was changed.

How each bug was shown is stated on it:

- **Run** – a vitest assertion that failed on this checkout (vitest 4.1.10, Node 24, no browser). The snippet is the test.
- **Traced** – the input and the lines it passes through, read in the source. Chromium cannot start in the sandbox, so anything that needs a real page is traced, and says so.

All paths are under `backend/src/`. The snippets share these helpers:

```ts
const field = (o = {}) => ({ selector: "input", type: "text", accessibleLabel: null, hasProgrammaticLabel: true,
  name: null, autocomplete: null, required: false, title: null, placeholder: null, visible: true, ...o });
const dom = (o = {}) => ({ tables: [], skipLinks: [], pageTitle: "T", headingTree: [], landmarks: [], images: [],
  interactiveElements: [], linkTexts: [], forms: [], focusOrderSample: [], animatedElements: [],
  respectsReducedMotion: false, ...o });
```

## Summary

| # | Bug | Effect | Shown |
|---|---|---|---|
| 1 | A scanned `.pdf` address is fetched with redirects followed and no guard on the hops | SSRF past `assertSafeUrl` on the public `/api/scan` | Run |
| 2 | Tabbing through an iframe with three or more controls is reported as a keyboard trap | False critical 2.1.2 A, 10 points | Run (evaluator), traced (browser) |
| 3 | 1.3.5 and the input-type note fire on checkboxes, radios, hidden and submit inputs | False AA failure | Run |
| 4 | "It fits at the 320px width" is stated when the 320px pass never ran | False statement in the report | Run |
| 5 | An axe violation inside a closed panel is carded twice, once at load and once when opened | Two cards with one fingerprint, double penalty | Run |
| 6 | A link whose text is a web address gets two cards for 2.4.4 | Double card, double penalty | Run |
| 7 | "No clearly labelled submit button" for a form whose submit is `<input type="submit">` | False statement | Run |
| 8 | robots.txt rules with non-ASCII paths never match | The crawl scans pages the site disallows | Run |
| 9 | SSRF guard: bracketed IPv6 literals are never recognised; `::`, most of fe80::/10, 100.64/10 and hex-form mapped addresses pass | Wrong refusal of public IPv6 sites; gaps in the DNS-answer check | Run |
| 10 | `form-error-silent` says the form "said nothing" when it validates with `alert()` | False serious 3.3.1 A | Traced |
| 11 | One oversized numeric entity in a sitemap throws out of functions documented never to throw | CLI exits 2 on an otherwise usable sitemap | Run |

Lower-confidence notes (mappings to the standard, not code faults) are at the end.

---

## 1. A scanned PDF address follows redirects with no guard

**Where:** `services/scanPipeline.ts:375` (`documentReport` calls `checkPdfDocument(url.toString())` with no options); `services/documents/checkPdf.ts:137–147` (`redirect: options.guard ? "manual" : "follow"`).

**Input:** `POST /api/scan` with `https://attacker.example/x.pdf`, which answers `302 Location: http://169.254.169.254/latest/meta-data/` (or any internal address).

**What the code does:** `scanUrlToReport` guards the first address with `assertSafeUrl` (line 432), sees `.pdf`, and hands it to `checkPdfDocument` without `guard`. With no guard, `downloadPdf` fetches with `redirect: "follow"`, so the server itself requests the internal address. `linkedDocuments.ts` passes a guard and checks every hop; the direct path does not. `routes/scan.ts:127` calls with `trustPrivateHosts` false, so this is the public service's path. The response is not echoed (it fails PDF parsing), but the request is made, and the error and timing differ by target.

**What it should do:** hold redirects and run `assertSafeUrl` on each hop, as the linked-document path already does, unless `trustPrivateHosts` is set.

**Shown (run, fails):**

```ts
vi.stubGlobal("fetch", async (url, init) => { calls.push({ url: String(url), redirect: init?.redirect }); return new Response("not a pdf"); });
await scanUrlToReport("https://93.184.216.34/report.pdf", false).catch(() => undefined);
expect(calls[0].redirect).toBe("manual");   // received "follow"
```

**Fix:** give `documentReport` the trust flag and pass the guard:

```ts
const result = await checkPdfDocument(url.toString(), trustPrivateHosts ? {} : { guard: async (u) => { await assertSafeUrl(u); } });
```

The same class of gap, smaller: `validateMarkup` uses `redirect: "error"`, which is safe.

---

## 2. Tabbing through a frame's controls is reported as a keyboard trap

**Where:** `services/render/renderPage.ts:2408–2410` (`readActive` in `captureKeyboardNavigation` follows `shadowRoot.activeElement` but not frames); `services/keyboard/analyzeKeyboard.ts:320–362` (three consecutive stops with one selector give `keyboard-focus-trap`).

**Input:** a page with a link, an `<iframe>` whose document holds three or more focusable controls (a video player, a map, a booking or payment frame), then a link.

**What the code does:** while focus moves between the controls inside the frame, the parent document's `document.activeElement` is the `<iframe>` element on every Tab. The walk records `iframe, iframe, iframe`. The evaluator reads three identical consecutive selectors as a trap: critical, 2.1.2 Level A, 10 points off, and the 2.1.2 row of the conformance table fails. The frame fixture in the suite (`qa-consent-frame-inner.html`) has two focusable elements, one short of the threshold, which is why no test catches it.

The same rule also fires on distinct elements that share a selector: the selector path is cut at six segments (`renderPage.ts:2414`), so three adjacent controls deeper than that with no ids and the same tag position collide.

**What it should do:** not count repeats on a frame as stuck focus. A trap inside a frame needs the frame's own active element to stay the same.

**Shown (run, fails; the browser half is traced):**

```ts
const f = evaluateKeyboardNav({ mouseOnly: [], reachedEnd: true, stops: [
  st("a:nth-of-type(1)", "a", u), st("iframe", "iframe"), st("iframe", "iframe"), st("iframe", "iframe", u), st("a:nth-of-type(2)", "a", u)] });
expect(f.find((x) => x.ruleId === "keyboard-focus-trap")).toBeUndefined();
// received: keyboard-focus-trap critical 2.1.2 iframe
```

**Fix:** in the evaluator, skip a run when `stop.tag === "iframe"` or `"frame"` (smallest change). Better, in `readActive`, descend into same-origin frames (`el.contentDocument?.activeElement`) and, for a cross-origin frame, record the stop once and mark it `inFrame` so repeats are not pushed.

---

## 3. 1.3.5 and the input-type note fire on controls that are not text fields

**Where:** `services/components/analyzeComponents.ts:203` (`allFields.filter((f) => fieldPurpose(f) && !f.autocomplete)`) and `:229–234`; fields come from `renderPage.ts` `forms[].fields`, which is every `input, select, textarea`.

**Input:**

```html
<input type="checkbox" name="newsletter" id="news"><label for="news">Email me product news</label>
<input type="radio" name="contact_by" id="r1"><label for="r1">Phone</label>
<input type="hidden" name="email_template">
```

**What the code does:** `fieldPurpose` matches the words "email" and "phone" in the label or name whatever the control is. Output: `component-form-autocomplete`, category accessibility, 1.3.5 AA, "Form fields that collect personal details (3 fields, e.g. the email address field)", and `component-input-type`, "Email or phone fields are set as plain text boxes (2 fields)". 1.3.5 applies to fields that collect the user's own data in a form `autocomplete` can describe; a checkbox, a radio and a hidden input are none of those. A text field labelled "Project name" is also matched by `\bname\b`, which is a looser case of the same rule.

**What it should do:** look only at visible text-entry controls.

**Shown (run, fails):**

```ts
const f = evaluateComponents(dom({ forms: [{ selector: "form", errorMessages: [], fields: [
  field({ selector: "#news", type: "checkbox", name: "newsletter", accessibleLabel: "Email me product news" }),
  field({ selector: "#r1", type: "radio", name: "contact_by", accessibleLabel: "Phone" }),
  field({ selector: "#h", type: "hidden", name: "email_template", visible: false }) ] }] }));
expect(f.find((x) => x.ruleId === "component-form-autocomplete")).toBeUndefined();
expect(f.find((x) => x.ruleId === "component-input-type")).toBeUndefined();
```

**Fix:**

```ts
const TEXT_ENTRY = new Set(["text", "email", "tel", "url", "search", "number", "password", "textarea", "select-one", ""]);
const identityFields = allFields.filter((f) => f.visible !== false && TEXT_ENTRY.has((f.type ?? "").toLowerCase()));
```

and use `identityFields` for both rules (for `wrongInputType`, `type === "text"` only).

---

## 4. "It fits at the 320px width" when the 320px pass did not run

**Where:** `services/mobile/analyzeMobile.ts:498–540`. `failed320` is `!!m.reflow320 && …`, so an absent `reflow320` reads as "did not fail".

**Input:** the phone pass measures sideways scroll at 390px (`documentScrollWidth` 800), and the 320px pass threw or timed out, so `reflow320` is undefined (`renderPage.ts:4827–4830` sets it only on success, and the scan lists "320px reflow" as incomplete).

**What the code does:** files the design-clarity note with "…It fits at the 320px width WCAG measures reflow at, so this is not a WCAG failure." Nothing was measured at 320px. A page that overflows at 390px is very likely to overflow at 320px too, so the sentence is probably the opposite of the truth, and 1.4.10 is not marked failing.

**What it should do:** say the 320px width was not measured.

**Shown (run, fails):**

```ts
const f = evaluateMobile({ viewportWidth: 390, documentScrollWidth: 800, overflowingElements: [{ selector: "table", snippet: "", overflowPx: 410 }],
  smallTapTargets: [], crowdedPairs: [], stickyCoverage: { totalPx: 0, viewportHeight: 844, elements: [] }, reflow320: undefined });
expect(f[0].description).not.toMatch(/It fits at the 320px width/);
```

**Fix:** a third branch: `const measured320 = !!m.reflow320;` and when `failed390 && !measured320`, end the description with "The 320px width WCAG measures reflow at could not be measured on this scan." and keep it out of the score, as now.

---

## 5. An axe violation inside a closed panel is carded twice

**Where:** `services/scanPipeline.ts:536` – `deterministic.push(...notePanelFindings(axeToFindings(opened.axe), opened.foundIn))` with no check against the load-time findings.

**Input:** a closed menu, `<div id="menu" hidden><ul role="heading">…`. axe runs fifteen rules on hidden content (`excludeHidden: false` in axe 4.14.1: `aria-allowed-role`, `aria-hidden-focus`, `duplicate-id-aria`, `color-contrast` where the panel is off-screen and not hidden, `meta-*`, `area-alt`, `accesskeys`, `link-in-text-block`, `marquee`, `blink`, `hidden-content`, `aria-hidden-body`, `no-autoplay-audio`). The load-time run reports `#menu > ul`. `openPanels` opens the menu and runs axe on the panel, which reports `#menu > ul` again.

**What the code does:** two findings with the same rule and selector, hence the same fingerprint (`a378d189140d1c81` in the run), two cards, twice the penalty (score 99 against 98 for one minor; 10 points for a serious one), and two rows sharing a triage key in storage.

**What it should do:** one fault, one card.

**Shown (run, fails):**

```ts
const v = { id: "aria-allowed-role", impact: "minor", tags: ["cat.aria", "best-practice"], help: "h", description: "d", helpUrl: "u",
  nodes: [{ target: ["#menu > ul"], html: "<ul role=\"heading\">" }] };
const main = axeToFindings({ violations: [v], incomplete: [] });
const opened = panelViolations([{ control: "#btn", controlName: "Menu", kind: "disclosure", panel: "#menu", violations: [v] }]);
const all = [...main, ...notePanelFindings(axeToFindings(opened.axe), opened.foundIn)];
expect(new Set(all.map(fingerprintFinding)).size).toBe(all.length);   // 1 vs 2
```

**Fix:** before the push, drop panel findings already present:

```ts
const seen = new Set(automatedFindings.map((f) => `${f.ruleId}|${f.selector}`));
const fromPanels = notePanelFindings(axeToFindings(opened.axe as AxeRunResult), opened.foundIn)
  .filter((f) => !seen.has(`${f.ruleId}|${f.selector}`));
```

---

## 6. A link whose text is a web address gets two cards

**Where:** `services/screenReader/analyzeScreenReader.ts:203–213` (comment: "raw URL – provable for links, and link-text-vague does not cover it. Scored for links."); `services/components/analyzeComponents.ts:104–109` (`looksVague` does cover it: `/^https?:\/\//i`).

**Input:** `<p>Terms: <a href="/terms">https://example.com/terms</a></p>`

**What the code does:** `sr-vague-link-name` (2.4.4 A, moderate) and `link-text-vague` (2.4.4 A, moderate) on the same element. Different rule ids, so the merge keeps both: two cards, 4 points, score 96. The comment in the screen-reader module records that this double card was fixed for the phrase list; the address branch was left in on a premise that is not true.

**Shown (run, fails):**

```ts
const sr = evaluateScreenReaderScript({ truncated: false, lines: [{ text: "link, “https://example.com/terms”", kind: "link", selector: "p > a", issueKind: "unhelpful" }] });
const comp = evaluateComponents(dom({ linkTexts: [{ selector: "p > a", text: "https://example.com/terms", href: "/terms" }] }));
expect([...sr, ...comp].filter((f) => f.wcagCriterion === "2.4.4")).toHaveLength(1);   // 2
```

**Fix:** in `scoreableName`, for links return only `isSymbolOnly(name)` plus `www.`-prefixed names (which `looksVague` does not match), or drop the `https?://` test from `looksVague`. One owner for the address case.

---

## 7. "No clearly labelled submit button" when the submit is an `<input>`

**Where:** `services/components/analyzeComponents.ts:277–280`; `services/render/renderPage.ts:556` (`interactiveElements` is `a[href], button`, first 60).

**Input:** `<form><input name="subject"><textarea name="msg"></textarea><input type="submit" value="Send"></form>`

**What the code does:** `hasSubmit` looks for a `button` in `dom.interactiveElements`. `<input type="submit">`, `<input type="image">` and `role="button"` elements are never in that list, and on a page with more than 60 links and buttons before the form a real `<button>` is cut off too. The page gets `component-submit-clarity`: the form "doesn't appear to have a clearly labelled submit button". The rule also passes when any button anywhere on the page has a name, so it is wrong in both directions.

**Shown (run, fails):**

```ts
const f = evaluateComponents(dom({
  interactiveElements: [{ type: "link", selector: "a", accessibleName: "Home", href: "/", hasVisibleText: true }],
  forms: [{ selector: "form", errorMessages: [], fields: [field({ name: "msg" }), field({ name: "subject" }), field({ type: "submit" })] }] }));
expect(f.find((x) => x.ruleId === "component-submit-clarity")).toBeUndefined();
```

**Fix:** the form already lists its own fields with their types: treat a field of type `submit` or `image` as the submit, and collect per form whether it holds a `button:not([type=button])` when the fields are read in `renderPage.ts`.

---

## 8. robots.txt rules with non-ASCII paths never match

**Where:** `services/crawl/sitemap.ts:51` (`parseRobotsTxt` keeps the rule path as written) and `:286` (`robotsPath` returns the URL's percent-encoded path).

**Input:** robots.txt `User-agent: *` / `Disallow: /über-uns`; the entry page links to `https://example.de/über-uns`.

**What the code does:** `robotsPath` gives `/%C3%BCber-uns`; the rule is `/über-uns`; the prefix test fails and `isAllowed` returns true. The audit scans a page the site told crawlers to stay out of. RFC 9309 section 2.2.2 says octets outside ASCII in a rule are percent-encoded before comparison. Affects German, French, Spanish and every non-Latin site whose robots.txt is written in UTF-8, which is the usual form.

**Shown (run, fails):**

```ts
const rules = parseRobotsTxt("User-agent: *\nDisallow: /über-uns\n");
expect(rules.isAllowed(robotsPath("https://example.de/über-uns")!)).toBe(false);   // true
const pages = selectPagesToAudit("https://example.de/", [{ href: "https://example.de/über-uns", text: "Über uns" }], 5, (p) => rules.isAllowed(p));
expect(pages).toHaveLength(1);   // 2: the disallowed page is picked
```

**Fix:** normalise both sides the same way. In `parseRobotsTxt`, percent-encode non-ASCII in each rule path (`path.replace(/[^\x00-\x7F]+/g, encodeURIComponent)`) and upper-case existing `%xx` escapes; `robotsPath` already yields the encoded form.

---

## 9. SSRF guard: IPv6 literals and several reserved ranges

**Where:** `middleware/ssrfGuard.ts:11` (`BLOCKED_HOSTNAMES` holds `"::1"`), `:14–36` (`isPrivateOrReservedIp`), `:64–68` (`net.isIP(hostname)`).

**What the code does:**

- `new URL("http://[::1]/").hostname` is `"[::1]"`, with brackets. It matches neither the blocked name `"::1"` nor `net.isIP`, so every IPv6 literal goes to `dns.lookup`, which fails. `http://[::1]/` is refused, but by accident and with "We couldn't find a site at that address", and a public site given by IPv6 literal (`http://[2606:4700:4700::1111]/`) cannot be scanned at all.
- `isPrivateOrReservedIp` returns false for `::` (the IPv6 form of `0.0.0.0`, which is blocked), for `fe90::1` to `febf::1` (link-local is fe80::/10; only the `fe80:` prefix is tested), for `::ffff:7f00:1` (the hex form of mapped 127.0.0.1; only the dotted form is handled), for `64:ff9b::7f00:1` (NAT64), and for 100.64.0.0/10 (carrier-grade NAT, used by some cloud metadata and internal networks). These matter when a hostname's DNS answer is one of them.

The mid-navigation check in `renderPage.ts` (line 4114 on) uses the same function, so the gaps carry over.

**Shown (run, fails):**

```ts
expect(isPrivateOrReservedIp("::")).toBe(true);              // false
expect(isPrivateOrReservedIp("febf::1")).toBe(true);         // false
expect(isPrivateOrReservedIp("::ffff:7f00:1")).toBe(true);   // false
expect(await assertSafeUrl("http://[::1]/").catch((e) => e.message)).toBe("This address can't be scanned.");   // "We couldn't find a site…"
expect(await assertSafeUrl("http://[2606:4700:4700::1111]/").then(() => "allowed", (e) => e.message)).toBe("allowed");   // refused
```

Decimal, hex, octal and short IPv4 forms, userinfo and `localhost.` are all refused correctly (checked).

**Fix:** strip the brackets first (`const host = hostname.replace(/^\[|\]$/g, "")`) and use `host` for the name set, `net.isIP` and the range test. Replace the string prefixes with `net.BlockList` (`addSubnet("fe80::", 10, "ipv6")`, `"fc00::", 7`, `"::", 128`, `"::1", 128`, `"64:ff9b::", 96`, `"100.64.0.0", 10`, and so on), and for `::ffff:` addresses parse the last 32 bits whichever form they are written in.

---

## 10. "The form said nothing" when it validates with `alert()`

**Where:** `services/interaction/openAndMeasure.ts:289–310` (`form-error-silent`, 3.3.1 A, serious, when `!said && !p.requestAttempted`); `probeForms` in the same file. There is no `page.on("dialog", …)` anywhere under `services/`.

**Input:** a form whose submit handler does `if (!email.value) { alert("Please enter your email address"); return false; }`.

**What the code does:** Playwright dismisses a dialog nobody listens for. The probe then looks in the DOM for an error message, a changed `aria-invalid`, a live region or moved focus, finds none, sees no request, and files "submitting it empty said nothing". The form did say what was wrong, in a dialog a screen reader reads and focus moves to, which meets 3.3.1.

**Shown:** traced, not run (needs a browser). The evaluator half is direct: `evaluateFormErrors([{ requiredEmpty: 1, requestAttempted: false, /* no message, no invalid, no live text, no focus move */ }])` returns `form-error-silent`, and the probe has no way to set anything for a dialog.

**Fix:** in `probeForms`, register `page.on("dialog", (d) => { dialogText = d.message(); void d.dismiss(); })` for the length of the submit, carry `dialogText` on the probe result, and treat a non-empty one as `said`.

---

## 11. One bad character reference throws out of the sitemap reader

**Where:** `services/crawl/sitemap.ts:174–175` (`String.fromCodePoint(Number(n))`), called from `parseSitemap`; `walkSitemaps` and `discoverFromSitemap` are documented "Never throws" (line 203).

**Input:** a sitemap with `<loc>https://example.com/a&#1114112;b</loc>` (any decimal or hex reference above U+10FFFF, as produced by broken CMS escaping).

**What the code does:** `RangeError: Invalid code point 1114112` leaves `parseSitemap`, `walkSitemaps` and `discoverFromSitemap`. `routes/audit.ts` catches around discovery, so the audit goes on without the sitemap; `cli.ts:544–548` does not, so `a11y-scan --sitemap …` exits 2 with every other address in the file unread, and the MCP `scan_site` call answers "Scan failed".

**Shown (run, fails):**

```ts
const r = await discoverFromSitemap("https://example.com/", { fetchText: async (u) => u.endsWith("robots.txt") ? null
  : "<urlset><url><loc>https://example.com/a&#1114112;b</loc></url></urlset>" }).catch((e) => "THREW " + e.message);
expect(typeof r).not.toBe("string");   // "THREW Invalid code point 1114112"
```

**Fix:** a safe decoder: `const cp = (n: number) => (Number.isInteger(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "\uFFFD");` used in both replacements.

---

## Notes that are about the standard, not about a code fault

Not counted above. Each is a mapping the code makes on purpose; the standard's own text suggests a different one.

- **`link-text-vague` as 2.4.4 Level A, one moderate card per link, up to 12** (`analyzeComponents.ts:408`). `linkTexts` carries no context, and 2.4.4 is met when the purpose is clear from the link text together with its sentence, list item, table cell or preceding heading. Link text judged on its own is 2.4.9, Level AAA. "Read more" under a card heading is carded as a Level A failure; twelve of them cost 24 points. Either collect the enclosing context (as axe's `identical-links-same-purpose` and ACT rule c487ae do) or file it as advisory.
- **`component-skip-link` as a 2.4.1 Level A failure when there is no skip link and no `main` landmark** (`analyzeComponents.ts:370`). Headings at the start of each section are a sufficient technique for 2.4.1 (H69), and the evaluator has `dom.headingTree` in hand without reading it.
- **`text-zoom-horizontal-scroll` under 1.4.4 AA** (`analyzeTextResize.ts:219`). Sideways scrolling at 200% text is not a loss of content or function under 1.4.4; it is 1.4.10's subject, at 320px.
- **The score's comment** (`services/merge/scoring.ts:48`, "a fix always raises the number by at least a little"). Past the join the curve is `round(900 / penalty)`, which is flat over wide bands: penalties 164 to 200 all give 5, so fixing four serious findings on a heavy page moves nothing (run: `computeScore` with 10 critical and 10 serious gives 5, with 10 and 6 gives 5). The comment or the rounding should change.
- **A relative `<loc>` in a sitemap** makes the CLI exit 2 with "Not a URL" for the whole run, where skipping the entry would do.

## Looked at and found sound

The robots.txt matcher apart from bug 8 (longest match, Allow over Disallow on a tie, `$`, `*`, CRLF, the scanner's own group); decimal, hex, octal and short IPv4 hosts in the guard; unlevelled findings counting in the score (tested, by design); target size read as 2.5.5 AAA and across to 2.5.8 in the readiness view; the WCAG 2.2 readiness statuses, including `not-measured`; navigation consistency across pages; the site roll-up of manual checks; the MCP protocol handler and `checkUrl`; CLI argument parsing and the `judge` gate; SARIF, JUnit, CSV and Markdown writers; the linked-document inventory and the guarded linked-PDF fetch; the overlay table; pixel contrast verdicts.
