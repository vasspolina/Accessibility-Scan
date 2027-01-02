# `a11y-scan` — the scanner in a pipeline

The hosted scanner can only reach what the public internet can reach. A pull
request preview on `localhost:3000` and a staging site behind a VPN are
exactly where a team wants the check to run, and no hosted service can see
either. So the same pipeline runs as a command, in your own process, against
whatever your network can reach.

```bash
a11y-scan https://example.com
```

## Installing

Three ways in, each one line once it is published. The npm package and the
image are prepared (`backend/package.json`, `backend/cli.Dockerfile`, and
`.github/workflows/release-cli.yml`, which publishes both when a `cli-v*`
tag is pushed) but **not published yet**, so the first two do not work
until the owner publishes them. The Action works now: it builds from this
repository at the ref you name.

```bash
# npm (once published)
npm install -g a11y-scan
npx playwright@1.66.1 install chromium --with-deps

# Docker (once published): output files land in the mounted directory
docker run --rm -v "$PWD:/work" ghcr.io/vasspolina/a11y-scan https://example.com --json report.json
```

```yaml
# GitHub Actions: use @main until a v1 tag exists
- uses: vasspolina/Accessibility-Scan@main
  with:
    url: http://localhost:3000
    args: --fail-on serious --sarif a11y.sarif
```

The Action's `url` takes one or more addresses, `args` any other options,
and `summary: "true"` (the default) writes the Markdown summary to the job
summary. Its `exit-code` output and its own exit code are the command's.
The browser is pinned: Playwright 1.66.1 and the Chromium it ships. A
Chromium from another Playwright version does not launch, and the command
says which line to run if it is missing.

Until the package is published, a checkout works too:

```bash
git clone git@github.com:vasspolina/Accessibility-Scan.git
cd Accessibility-Scan/backend
npm ci                                    # builds dist/ via the prepare step
npx playwright install chromium --with-deps
npm link                                  # puts `a11y-scan` on your PATH
```

Node 24 or later. The backend's own CI runs this from a temporary directory
and checks the three exit codes, and the `Install paths` workflow runs the
Action, builds and runs the image, and checks what npm would publish (the
compiled command and its README, never the widgets or their fonts).

## Exit codes

These are the interface a CI job actually consumes:

| Code | Meaning |
| --- | --- |
| `0` | every threshold given was met |
| `1` | a threshold was not met — the output says which |
| `2` | the scan could not be completed (bad arguments, network, crash) |

**With no thresholds it reports and exits 0.** A first run should tell a team
where they stand, not fail their build on the day they add it.

`2` is deliberately not `1`. A build that fails because the site got worse and
a build that fails because the scanner could not load the page are different
events, and a job that cannot tell them apart will eventually treat a broken
scanner as a clean site.

## Options

| Option | What it does |
| --- | --- |
| `--min-score <0-100>` | fail when the score is below this |
| `--fail-on <severity>` | fail on any finding at `critical`, `serious`, `moderate` or `minor` and worse |
| `--baseline <file>` | compare against a saved baseline |
| `--max-new <n>` | allow up to n new findings against that baseline (default 0) |
| `--write-baseline` | write the baseline from this run and exit 0 |
| `--sitemap <url>` | scan the pages a sitemap lists (see Several pages) |
| `--max-pages <n>` | take at most n pages from the sitemap (default 25) |
| `--include <pattern>` | take only the sitemap's pages under this path pattern; may be repeated (see Choosing pages) |
| `--exclude <pattern>` | leave these out; may be repeated |
| `--urls <file>` | scan the addresses in a text file, one on each line |
| `--login-url <url>` | sign in through this form first (see Pages behind a login) |
| `--username-selector`, `--password-selector`, `--submit-selector <css>` | the form's fields and button, when they are not found without |
| `--json <file>` | write the full report as JSON |
| `--sarif <file>` | write the findings as SARIF 2.1.0, which GitHub shows inline on the pull request |
| `--junit <file>` | write the findings as JUnit XML, the test report GitLab, Jenkins and Azure Pipelines read |
| `--csv <file>` | write the findings as a spreadsheet, one row for each finding |
| `--markdown <file>` | write a summary for a job summary or a pull request comment |
| `--tickets <file>` | write one ticket's text per fault, to paste into any tracker (see Findings as tickets) |
| `--github-issues <owner/name>` | file those tickets as GitHub issues, once each; the token comes from `GITHUB_TOKEN` |
| `--manual-checks <file>` | write the checks a person makes by hand, with steps, written from what the scan saw on each page (see Manual checks) |
| `--server <url>` | save the report into a hosted instance's history |
| `--api-key <key>` | with this key; or set `A11Y_SERVER` and `A11Y_API_KEY` in the environment |
| `--ai` | include the AI review (needs `ANTHROPIC_API_KEY`) |
| `--quiet` | print only the verdict line |

### Scanning localhost

The command does this and the HTTP API refuses to, on purpose. Over HTTP a
stranger names a URL and the *server* fetches it, so `127.0.0.1` and the
private ranges have to be blocked — that is a confused deputy. A command has
no stranger: the person who typed the URL owns the machine doing the
fetching, the same trust model as `curl`. Only the scheme is still checked,
because `file://` reads the local disk.

### Pages behind a login

The command can sign in and then scan. Give it one of two things, always in
the environment:

| Variable | What it holds |
| --- | --- |
| `A11Y_COOKIES` | the cookies of a session you opened in a browser, as `name=value; name2=value2` or as a JSON list of `{"name","value","domain","path"}` |
| `A11Y_USERNAME` and `A11Y_PASSWORD` | an account, used with `--login-url` |

```yaml
      - name: Scan the account pages
        env:
          A11Y_USERNAME: ${{ secrets.TEST_ACCOUNT }}
          A11Y_PASSWORD: ${{ secrets.TEST_ACCOUNT_PASSWORD }}
        run: a11y-scan --urls account-pages.txt --login-url https://staging.example.com/login
```

There is no option for a password or a cookie, because options are kept in
shell history and printed in job logs. The command never prints them, and
takes them out of any browser error it prints. They are held in memory for
the run and written nowhere.

The user name field, the password field and the button are found without help
on most forms. When they are not, name them with `--username-selector`,
`--password-selector` and `--submit-selector`. The form is filled once,
however many pages the run has, and every page starts from that session. A
form with a second step (a code by text message, a CAPTCHA) cannot be used:
open a session yourself and give its cookies.

The form's address has to be public. On localhost and private addresses a
form sign-in is refused, and cookies are the way in:

```bash
a11y-scan http://localhost:3000/account     # with A11Y_COOKIES set
```

A page the sign-in did not open is a page that could not be scanned (exit 2,
or 1 when a threshold was missed on another page). The sign-in form is never
reported in its place. Each page is opened once with the session before it is
scanned. A page that goes to a sign-in form, or that shows the same password
form with the session as without it, is not scanned, and the run says so.
With cookies, add `--login-url` when the form's address does not look like
one: it is then used to recognise the form. An unset secret, which reaches a
job as an empty string, stops the run as well.

What else changes in a signed-in run:

- Every address has to be on one host, so a session is never sent to another
  site.
- From a sitemap, no page is opened whose address reads as signing out,
  deleting, cancelling or unsubscribing. The run prints how many it left out.
  An address you name is opened.
- The report has no pictures of the elements.
- PDFs, linked or named, are fetched without the session.
- The report quotes the pages as that account sees them, and so do the files,
  the tickets and a saved report. Use a test account.

## Several pages

One command can scan a list of pages. Name them, put them in a file, or
point at the sitemap:

```bash
a11y-scan http://localhost:3000 http://localhost:3000/contact
a11y-scan --urls pages.txt
a11y-scan --sitemap https://staging.example.com/sitemap.xml --max-pages 40
```

`--sitemap` reads a urlset, a sitemap index (it follows the index to its
children) or a plain text sitemap, gzipped or not. Given a site's address in
place of a sitemap's, it looks in `robots.txt` and then at `/sitemap.xml`.
A sitemap with no page addresses ends the run with exit 2: a sitemap that
moved must not turn the job into one that scans nothing and passes.

Only the sitemap's pages are cut to `--max-pages`. An address you named, on
the command line or in the file, is always scanned. The run prints how many
pages the sitemap lists and how many it took:

```
  sitemap lists 312 pages; scanning 25 (raise --max-pages to scan more)
```

Two pages are scanned at a time, which is what the browser pool allows.

### Choosing pages

`--include` and `--exclude` choose among a sitemap's pages by their path:

```bash
a11y-scan --sitemap https://example.com/sitemap.xml --include "/shop/**" --include /contact --exclude "/**/print"
```

| In a pattern | Means |
| --- | --- |
| `*` | any run of characters inside one path segment: `/shop/*`, `/help/*-guide` |
| `**` | any number of whole segments, none included: `/shop/**` is `/shop` and everything under it |

There are no other wildcards, and a pattern that uses one from another
language (`{a,b}`, `[ab]`, `?`) is refused. A pattern starts with `/`, covers
the whole path, and keeps upper and lower case apart. The query string is not
looked at. A page is taken when it matches one of the includes, if there are
any, and none of the excludes. Put quotes round a pattern, or the shell may
read the stars. Up to 20 of each can be given.

```
  sitemap lists 312 pages; 40 match the patterns; scanning 25 (raise --max-pages to scan more)
```

An address you named is scanned whatever the patterns say. When no page of
the sitemap matches, nothing is scanned and the run exits 2: a section that
was renamed must not turn the job into one that passes on nothing.

The hosted service takes the same patterns for a site audit, as `include` and
`exclude` on `POST /api/audit`:

```bash
curl -X POST https://your-scanner/api/audit -H "Content-Type: application/json" \
  -d '{"url":"https://example.com","maxPages":10,"include":["/shop/**"],"exclude":["/**/print"]}'
```

The address in `url` is always scanned. The audit's `patterns` field says how
many of the pages it found matched and how many were left out. When none
matched, only that address was scanned and `patterns.message` says so.

A site audit that finds more pages than it may scan takes pages of different
kinds. Addresses of one shape are read as one kind (`/product/1` and
`/product/2`, or a list of articles under `/news`), and one page of each kind
is taken before a second of any. Contact, booking, shop and legal pages still
come first. `--sitemap` does not do this: it takes the sitemap's pages in the
sitemap's own order.

What changes with more than one page:

- `--min-score` applies to every page, and the failure names the pages
  below it.
- `--fail-on` counts findings across all pages.
- The baseline keys each finding by its page's path as well as its
  fingerprint, so the same fault on a new page is a new finding. The path
  has no host in it: a baseline written against `localhost:3000` matches
  the same pages on staging. Only a run that crosses hosts puts the host in
  the key, since two sites both have a `/`. A baseline written from a single page still
  works; it names no page, so its entries match that finding on any page.
- `--json` writes `{ "pages": [...], "failed": [...] }`. With one page it
  writes the report itself, as before.
- A page that cannot be scanned does not stop the others. If no threshold
  was missed the run then exits 2 and says `INCOMPLETE`, never 0: a page
  nobody looked at did not meet a threshold. If a threshold was missed the
  exit is 1, because that much is known. `--write-baseline` refuses to
  write when a page failed.

## Output for other tools

| File | Read by |
| --- | --- |
| `--sarif` | GitHub code scanning; Azure DevOps with the SARIF tab extension |
| `--junit` | the test report in GitLab, Jenkins, Azure Pipelines, CircleCI, Bitbucket |
| `--csv` | a spreadsheet: page, severity, rule, WCAG criterion and level, EN 301 549 clause, ICT Baseline test, issue, what to do, element, fingerprint |
| `--markdown` | `$GITHUB_STEP_SUMMARY`, or a pull request comment |

Every format holds accessibility findings only. Design notes and dark
patterns are in the JSON report.

JUnit has no passed cases. Each finding is a failed case in its page's
suite, a page with none is an empty suite, and a page that could not be
scanned is an error. The scanner never says a page passed, and a column of
green ticks in a build's test tab would say exactly that.

The EN 301 549 clause is the WCAG criterion with 9 in front (1.4.3 is
clause 9.1.4.3), for Level A and AA. AAA has no clause in the standard and
gets none here. It is in the SARIF `properties` as `en301549` too.

The ICT Baseline test is the check US federal agencies use for the same fault
under Section 508, from the [ICT Testing Baseline for Web](https://ictbaseline.access-board.gov/web-baselines/)
3.1 (`8.A` is contrast). It covers WCAG 2.0 A and AA only, so a WCAG 2.1 or 2.2
criterion has none. In SARIF it is `ictBaseline`.

A cell in the CSV that starts with `=`, `+`, `-` or `@` gets a leading
apostrophe. Those cells hold text from the scanned page, and a spreadsheet
would otherwise run them as formulas.

### GitLab

```yaml
accessibility:
  script:
    - a11y-scan --sitemap http://localhost:3000/sitemap.xml --baseline .a11y-baseline.json --junit a11y.xml
  artifacts:
    when: always
    reports:
      junit: a11y.xml
```

### A summary on the GitHub job

```yaml
      - name: Scan
        run: a11y-scan http://localhost:3000 --baseline .a11y-baseline.json --markdown a11y.md
      - if: always()
        run: cat a11y.md >> "$GITHUB_STEP_SUMMARY"
```

## Working with an existing site

A team that already has failures does not want a score gate on day one — it
wants "no worse than yesterday". That is the baseline:

```bash
a11y-scan https://staging.example.com --write-baseline --baseline .a11y-baseline.json
```

Commit that file. From then on:

```bash
a11y-scan https://staging.example.com --baseline .a11y-baseline.json
```

A finding's identity is its rule plus its selector, so re-ordering a page does
not read as a page full of new problems.

**One limit, measured rather than assumed.** A few rules card once for the
whole page — the screen-reader name rules, the faint-border rule — using the
first offending element as the selector. Adding a second offender to a page
that already has one grows that card's count without changing its
fingerprint, so the baseline comparison alone does not notice. This was
tested both ways: a new vague *link* (carded per element) trips the gate, a
new vague *button* (carded per page) does not. That is why the run also
prints the total when it moves without the fingerprints moving:

```
  vs baseline: 0 new · 0 fixed · total +1 (a page-level card changed size)
```

Read that line. A `--min-score` gate alongside the baseline catches the same
cases from the other direction.

## GitHub Actions

```yaml
name: accessibility

on:
  pull_request:
  push:
    branches: [main]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24

      - run: npm ci
      - run: npx playwright install chromium --with-deps

      # Build and serve the site the pull request actually produces. This is
      # the whole reason the scanner runs here rather than against production:
      # the version being reviewed does not exist on the internet yet.
      - run: npm run build
      - run: npx serve -l 3000 dist &
      - run: npx wait-on http://localhost:3000

      - name: Scan
        run: |
          a11y-scan http://localhost:3000 \
            --baseline .a11y-baseline.json \
            --json a11y-report.json

      # Uploaded whether or not the scan passed — the report is most wanted
      # on the run that failed.
      - if: always()
        uses: actions/upload-artifact@v4
        with:
          name: accessibility-report
          path: a11y-report.json
```

### Findings on the pull request

Add `--sarif a11y.sarif` to the scan line and upload it. Each finding then
appears as an annotation on the pull request, which is where a developer
actually meets it:

```yaml
      - if: always()
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: a11y.sarif
```

A web page has no file and line, so the location is the URL and the CSS
selector. The fingerprint is the same rule-plus-selector the baseline uses,
so GitHub keeps a finding's identity across runs the same way.

### Findings as tickets

`--tickets a11y-tickets.md` writes one ticket for each fault on each page,
worst first. A fault on forty elements is one ticket that lists the forty
selectors (up to twenty, then a count), not forty tickets. Each ticket has
the page, severity, WCAG criterion and level, EN 301 549 clause, ICT
Baseline test, rule, what to do, the elements, an example element and the
fingerprints.

With a server (see Into the hosted history), findings the owner marked
ignored or false positive get no ticket. A finding marked fixed that the scan
still finds does get one.

`--github-issues owner/name` files the same tickets as issues, labelled
`accessibility`, `severity:<level>` and `wcag-<criterion>`:

```yaml
    permissions:
      issues: write
    steps:
      # …
      - name: Scan
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: a11y-scan https://staging.example.com --github-issues ${{ github.repository }}
```

Each issue carries a hidden key (the page and the rule). Before filing, the
run reads the open issues labelled `accessibility`, so a fault that already
has an open issue is not filed again; closing the issue lets a fault that
comes back be filed anew. At most 25 are filed in one run. Filing never
changes the exit code: a refused token is printed and the thresholds still
decide. When a site's triage cannot be read, no issues are filed for that
site and the run says so, because it cannot tell which findings were set
aside.

The hosted service does the same over HTTP. `POST /api/tickets/draft` with
`{"reports":[…]}` returns the ticket text with no token. `POST /api/tickets`
with a `target` files them: `{"kind":"github","repo":"owner/name","token":"…"}`
or `{"kind":"jira","site":"https://team.atlassian.net","email":"…","token":"…","projectKey":"WEB"}`.
Findings that a report marks as ignored, false positive or fixed are left out
there.
The token is used for that request only: never stored, logged or sent back.
Requests go only to `api.github.com` or the caller's own `*.atlassian.net`
site. In Jira the key is a label (`a11y-<key>`), and an issue counts as open
until its status is Done.

### Into the hosted history

A CLI report never passes through the hosted service, so on its own it is
never saved. With a key it joins the same record as a scan made through the
product — the same history, the same open questions, the same verdicts:

```yaml
      - name: Scan
        env:
          A11Y_SERVER: https://your-scanner
          A11Y_API_KEY: ${{ secrets.A11Y_API_KEY }}
        run: a11y-scan http://localhost:3000 --baseline .a11y-baseline.json
```

A save that fails is printed as a warning and does not change the exit
code: the scan completed and the thresholds still get their verdict.

With a server the run also reads the site's triage. Findings the owner has
marked ignored or false positive are left out of `--fail-on`, the baseline
comparison and the tickets, and the run prints how many it left out: a gate
that quietly stopped counting things is the failure this command refuses. A
finding marked fixed that is still found counts, and the run says so. The
score is never adjusted, and the JSON, SARIF, JUnit, CSV and Markdown files
leave no finding out for its triage.

Swap the baseline line for `--min-score 90 --fail-on serious` once the
backlog is cleared and you want to hold a standard rather than a position.

### Updating the baseline

When a pull request legitimately adds a finding — a third-party embed, a
change being shipped knowingly — re-run with `--write-baseline` and commit the
result in that same pull request. The diff shows what was accepted and who
accepted it, which is the point: an accepted failure should be visible in
review, not silently allowed by a raised `--max-new`.

## Linked documents

When the page links to PDFs or to Word, Excel or PowerPoint files, the run
prints one line of counts:

```
  documents: 9 PDF (2 opened, 2 with faults, 7 not opened) · 1 Word, Excel or PowerPoint (counted, never opened)
```

A page scan opens the first two PDFs on the page's own origin and checks
each for tags, a title, a language, image descriptions and headings. The
rest are counted. Office files are counted and never opened. Which
documents, why each was not opened and what was found in the two that were
is in the JSON report under `documents`.

A linked document's faults are the document's. They are not among the
page's findings, they do not move the score, and no threshold
(`--min-score`, `--fail-on`, the baseline) sees them. To hold a PDF to a
threshold, scan its address: `a11y-scan https://example.com/form.pdf`.

## Manual checks

A scan settles what a rule can measure. The report also carries
`manualChecks`: the tests a person makes by hand, written from what the scan
saw on that page. A page with a form gets the label, wrong-answer and
keyboard checks about that form and its fields; a page with video gets the
captions check about those videos; a dialog, a menu, tabs or a carousel each
get that component's keyboard test; images that have a description get the
review of those descriptions. A form that takes a payment or a new password
gets a check for a review step, and a CAPTCHA one for a second kind. Lines set
like headings, lists typed by hand and passages that look like another language
than the code says are listed for a person to judge. A page with no video gets
no captions check.
Four checks are written for every page: the Tab walk, the focus outline,
400% zoom, and a screen reader pass.

Each check has the WCAG criteria it serves, what the scan saw (`found`),
why a rule cannot settle it (`why`), what the tester needs (`needs`), the
page's own elements (`targets`, the first eight, and `targetCount`),
numbered `steps`, and what a `pass` and a `fail` look like.

`--manual-checks manual.md` writes them as a document, one section for each
page. `--markdown` names them in a table, and the terminal prints how many
were written. They are not findings: nothing in them is counted in the
score, a threshold or the baseline.

A check that is missing means the scan did not see that kind of element as
the page loaded. A player built when a visitor presses play is not seen, and
neither is anything behind a login in a run that does not sign in.

## Checks that did not finish

The run prints this when a probe was cut short:

```
  NOTE: these checks did not finish – keyboard walk
```

A score computed from checks that did not all run is not comparable with one
that did. Treat a trend line built from both as measuring the weather, not
the site.

## An accessibility overlay on the page

The run prints this when the page loads a third-party accessibility overlay
it recognises, one line per overlay:

```
  NOTE: accessibility overlay loaded – accessiBe (https://acsbapp.com/apps/app/dist/js/app.js), widget on the page during the scan
```

It is a statement of what was seen, not a finding. It has no severity, it
never changes the score, the counts or the exit code, and `--baseline` does
not track it. The same facts are in the JSON report under `meta.overlays`:
`vendor`, `scriptUrl` (the script as the page loaded it, query string
removed) and `widgetOnPage`.

"Widget on the page" means the element the vendor's script builds was in the
document, so the score was measured with the overlay running. "Widget not on
the page" means the script tag was there and the widget had not started in
the scan's browser. UserWay's loader, for one, does not start for a user
agent containing "bot", and the scanner declares itself as `A11yCheckerBot`.

The vendors it recognises, and what each was checked against, are listed in
`backend/src/services/overlay/analyzeOverlay.ts`.
