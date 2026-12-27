// Scans the sample pages of the ICT Testing Baseline Alignment Framework
// (GSA, https://baselinealignment.section508.gov) with the full pipeline,
// writes what each one produced and prints how the scanner did.
//
// The checkout is https://github.com/GSA/baselinealignment and the JSON is the
// test case download on that site's test cases page. Build first
// (npm run build), then:
//   node scripts/ict-baseline-run.mjs <checkout> <baselineTestCases.json> out.json
// All 147 pages take about ten minutes, two at a time. Twelve of them are kept as a test:
// test/ictBaseline.test.ts.
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { scanUrlToReport } from "../dist/services/scanPipeline.js";

const [root, indexFile, out, only] = process.argv.slice(2);
if (!root || !indexFile || !out) {
  console.error("usage: node scripts/ict-baseline-run.mjs <framework checkout> <baselineTestCases.json> <out.json> [id prefix]");
  process.exit(2);
}
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".gif": "image/gif", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".vtt": "text/vtt" };
const base = path.resolve(root);
const server = createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname).replace(/^\/baselinealignment/, "");
  const file = path.resolve(base, "." + pathname);
  if (!file.startsWith(base + path.sep)) return void res.writeHead(403).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { port } = server.address();

const cases = JSON.parse(await readFile(indexFile, "utf8")).filter((c) => !only || c.testCaseID.startsWith(only));
const results = [];
let next = 0;
let done = 0;
const worker = async () => {
  while (next < cases.length) {
    const c = cases[next++];
    const started = Date.now();
    try {
      const report = await scanUrlToReport(`http://127.0.0.1:${port}/baselinealignment${c.sampleFileUrl}`, false, undefined, false, "en", true, undefined, "count-for-site-audit");
      results.push({
        id: c.testCaseID, name: c.testCaseName, expected: c.baselineExpectedResult, criterion: c.standardReference,
        findings: report.findings.map((f) => ({ ruleId: f.ruleId, category: f.category, wcag: f.wcagCriterion, level: f.wcagLevel, severity: f.severity, selector: f.selector, title: f.title ?? f.description })),
        undecided: (report.undecidedChecks ?? []).map((u) => u.ruleId),
        row: report.conformance?.criteria.find((x) => x.id === c.standardReference)?.status,
        manual: (report.manualChecks ?? []).map((m) => ({ id: m.id, criteria: m.criteria.map((x) => x.id), targets: m.targets?.length ?? 0 })),
        incomplete: report.meta.incompleteChecks ?? [], ms: Date.now() - started,
      });
    } catch (e) {
      results.push({ id: c.testCaseID, name: c.testCaseName, expected: c.baselineExpectedResult, criterion: c.standardReference, error: String(e), ms: Date.now() - started });
    }
    done += 1;
    if (done % 10 === 0 || done === cases.length) console.log(`${done}/${cases.length}`);
  }
};
await Promise.all(Array.from({ length: Number(process.env.MAX_CONCURRENT_RENDERS ?? 2) }, worker));
await writeFile(out, JSON.stringify(results, null, 1));
server.close();
console.log(`wrote ${out}`);

// A finding under the criterion the page was written to test, else a check by
// hand that names it, else what the conformance table says of it.
const answer = (r) =>
  r.error ? "error"
  : r.findings.some((f) => f.wcag === r.criterion) ? "finding"
  : r.manual.some((m) => m.criteria.includes(r.criterion)) ? "check by hand"
  : r.row === "no-issues-found" ? "no issues found"
  : `table: ${r.row}`;
for (const expected of ["FAIL", "PASS", "DNA"]) {
  const rows = results.filter((r) => r.expected === expected);
  const count = {};
  for (const r of rows) count[answer(r)] = (count[answer(r)] ?? 0) + 1;
  console.log(`${expected} (${rows.length}): ${Object.entries(count).map(([k, n]) => `${k} ${n}`).join(", ")}`);
  const odd = rows.filter((r) => answer(r) === (expected === "FAIL" ? "no issues found" : "finding") || r.error);
  if (odd.length > 0) console.log(`  ${expected === "FAIL" ? "passed over" : "reported all the same"}: ${odd.map((r) => r.id).join(", ")}`);
}
process.exit(0);
