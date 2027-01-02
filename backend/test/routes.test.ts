import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";

/**
 * The HTTP layer, exercised with inject() — no port, no browser.
 *
 * Every bug found in the week the storage routes shipped lived here: the
 * CORS method list, the rate-limit budget, a query parse that silently
 * dropped a filter. The unit suites could not see any of them, and no test
 * of this kind existed. Each case below is one of those, or the shape of
 * one.
 */

let dir: string;
let app: FastifyInstance;
const ADMIN = "test-admin-token";

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "a11y-routes-"));
  process.env.DB_PATH = join(dir, "routes.db");
  process.env.DB_DURABLE = "false";
  process.env.ADMIN_TOKEN = ADMIN;
  process.env.ALLOWED_ORIGINS = "https://shop.test";
  process.env.RATE_LIMIT_MAX = "5";
  process.env.STORED_RATE_LIMIT_MAX = "120";
  const { buildApp } = await import("../src/app.js");
  app = await buildApp();
  await app.ready();
});

afterAll(async () => {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
});

const report = (url: string, score = 70) => ({
  url,
  scannedAt: new Date().toISOString(),
  score,
  summary: { critical: 0, serious: 1, moderate: 0, minor: 0, total: 1 },
  categorySummary: { accessibility: 1, designClarity: 0, darkPattern: 0 },
  findings: [
    {
      id: "f1",
      source: "automated",
      severity: "serious",
      category: "accessibility",
      selector: "img",
      description: "d",
      suggestedFix: "f",
      ruleId: "image-alt",
      wcagCriterion: "1.1.1",
    },
  ],
  conformance: {
    standard: "WCAG 2.1 Level AA (EN 301 549)",
    failed: 1,
    noIssuesFound: 0,
    needsReview: 1,
    notMeasured: 0,
    total: 2,
    failedByLevel: { A: 1, AA: 0 },
    criteria: [
      { id: "1.1.1", name: "Non-text Content", level: "A", coverage: "automated", plain: "p", failing: "f", status: "failed", findingCount: 1 },
      { id: "1.2.2", name: "Captions (Prerecorded)", level: "A", coverage: "manual", plain: "Do your videos have captions?", failing: "f", status: "needs-review", findingCount: 0 },
    ],
  },
  meta: { axeVersion: "4", renderTimeMs: 1, aiReviewTimeMs: 0, aiReviewStatus: "skipped_no_key" },
});

const auth = (key: string) => ({ authorization: `Bearer ${key}` });

async function mintKey(email: string): Promise<string> {
  const res = await app.inject({ method: "POST", url: "/api/accounts", headers: auth(ADMIN), payload: { email } });
  expect(res.statusCode).toBe(200);
  return res.json().apiKey as string;
}

describe("what the deployer switched on", () => {
  it("says so, with how much there is", async () => {
    const res = await app.inject({ method: "GET", url: "/api/storage" });
    const { storage } = res.json();
    expect(storage.configured).toBe(true);
    expect(storage.durable).toBe(false);
    expect(storage.size).toMatchObject({ scans: expect.any(Number), accounts: expect.any(Number) });
    expect(storage.retention.scanDays).toBeGreaterThan(0);
    expect(storage.schemaVersion).toBeGreaterThanOrEqual(2);
  });
});

describe("the operator's door", () => {
  it("is closed without the admin token, and open only with it", async () => {
    expect((await app.inject({ method: "POST", url: "/api/accounts", payload: { email: "x@t.invalid" } })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/api/accounts", headers: auth("wrong") })).statusCode).toBe(403);
    const created = await app.inject({ method: "POST", url: "/api/accounts", headers: auth(ADMIN), payload: { email: "ops@t.invalid" } });
    expect(created.statusCode).toBe(200);
    expect(created.json().apiKey).toMatch(/^ascan_/);
    const list = await app.inject({ method: "GET", url: "/api/accounts", headers: auth(ADMIN) });
    expect(list.json().accounts.some((a: { email: string }) => a.email === "ops@t.invalid")).toBe(true);
  });

  it("deletes an account with everything it owns, and says what went", async () => {
    const key = await mintKey("gone@t.invalid");
    await app.inject({ method: "POST", url: "/api/scans", headers: auth(key), payload: report("https://gone.test/") });
    await app.inject({ method: "POST", url: "/api/verdicts", headers: auth(key), payload: { origin: "https://gone.test", criterion: "1.2.2", status: "not-applicable", decidedBy: "T" } });
    const me = await app.inject({ method: "GET", url: "/api/account", headers: auth(key) });
    const id = me.json().account.id;
    const del = await app.inject({ method: "DELETE", url: `/api/accounts/${id}`, headers: auth(ADMIN) });
    expect(del.statusCode).toBe(200);
    expect(del.json().removed).toEqual({ scans: 1, verdicts: 1, keys: 1 });
    // The key died with it.
    expect((await app.inject({ method: "GET", url: "/api/account", headers: auth(key) })).statusCode).toBe(401);
    expect((await app.inject({ method: "DELETE", url: `/api/accounts/${id}`, headers: auth(ADMIN) })).statusCode).toBe(404);
  });
});

describe("history", () => {
  it("needs a key, and refuses a wrong one", async () => {
    expect((await app.inject({ method: "GET", url: "/api/scans" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/api/scans", headers: auth("ascan_nope") })).statusCode).toBe(401);
  });

  it("takes a report scanned elsewhere into the record", async () => {
    const key = await mintKey("cli@t.invalid");
    const saved = await app.inject({ method: "POST", url: "/api/scans", headers: auth(key), payload: report("https://cli.test/pricing") });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().savedAs).toBeTruthy();
    expect(saved.json().origin).toBe("https://cli.test");

    // A body that is not a report is not stored.
    const junk = await app.inject({ method: "POST", url: "/api/scans", headers: auth(key), payload: { hello: "world" } });
    expect(junk.statusCode).toBe(400);

    // The natural thing to ask with is the URL that was scanned.
    const byPage = await app.inject({ method: "GET", url: "/api/scans?origin=https://cli.test/pricing", headers: auth(key) });
    expect(byPage.json().scans).toHaveLength(1);
  });

  it("refuses a bad query rather than silently dropping the filter", async () => {
    const key = await mintKey("query@t.invalid");
    const res = await app.inject({ method: "GET", url: "/api/scans?origin=https://q.test&limit=abc", headers: auth(key) });
    expect(res.statusCode).toBe(400);
  });

  it("does not show one account another's scan", async () => {
    const a = await mintKey("a@t.invalid");
    const b = await mintKey("b@t.invalid");
    const saved = await app.inject({ method: "POST", url: "/api/scans", headers: auth(a), payload: report("https://a.test/") });
    const id = saved.json().savedAs;
    expect((await app.inject({ method: "GET", url: `/api/scans/${id}`, headers: auth(b) })).statusCode).toBe(404);
    expect((await app.inject({ method: "DELETE", url: `/api/scans/${id}`, headers: auth(b) })).statusCode).toBe(404);
    expect((await app.inject({ method: "GET", url: `/api/scans/${id}`, headers: auth(a) })).statusCode).toBe(200);
  });
});

describe("guided manual testing", () => {
  it("asks what the stored scan could not decide, records the answer, and exports it", async () => {
    const key = await mintKey("guided@t.invalid");
    await app.inject({ method: "POST", url: "/api/scans", headers: auth(key), payload: report("https://g.test/home") });

    const q1 = await app.inject({ method: "GET", url: "/api/verdicts/questions?origin=https://g.test/home", headers: auth(key) });
    expect(q1.statusCode).toBe(200);
    expect(q1.json().open).toBe(1);
    expect(q1.json().questions[0].criterion).toBe("1.2.2");

    const rec = await app.inject({
      method: "POST",
      url: "/api/verdicts",
      headers: auth(key),
      payload: { origin: "https://g.test", criterion: "1.2.2", status: "not-applicable", note: "No video.", decidedBy: "Tester", pageUrl: "https://g.test/home", answersCheck: "video-caption" },
    });
    expect(rec.statusCode).toBe(200);
    expect(rec.json().verdict.pageUrl).toBe("https://g.test/home");
    expect(rec.json().verdict.answersCheck).toBe("video-caption");

    const q2 = await app.inject({ method: "GET", url: "/api/verdicts/questions?origin=https://g.test", headers: auth(key) });
    expect(q2.json().open).toBe(0);
    expect(q2.json().answered).toBe(1);

    const exp = await app.inject({ method: "GET", url: "/api/account/export", headers: auth(key) });
    expect(exp.statusCode).toBe(200);
    expect(exp.json().scans).toHaveLength(1);
    expect(exp.json().verdicts[0].decidedBy).toBe("Tester");
  });

  it("refuses a criterion nothing reads, and a verdict nobody signed", async () => {
    const key = await mintKey("refuse@t.invalid");
    const bad = await app.inject({ method: "POST", url: "/api/verdicts", headers: auth(key), payload: { origin: "https://r.test", criterion: "9.9.9", status: "supports", decidedBy: "T" } });
    expect(bad.statusCode).toBe(400);
    const unsigned = await app.inject({ method: "POST", url: "/api/verdicts", headers: auth(key), payload: { origin: "https://r.test", criterion: "1.2.2", status: "supports", decidedBy: "" } });
    expect(unsigned.statusCode).toBe(400);
  });
});

describe("the browser can reach every route", () => {
  it("advertises DELETE to a page on an allowed origin", async () => {
    // It advertised "POST, GET" while two routes were DELETE. Both were
    // unreachable from a browser however correct the handler.
    const res = await app.inject({
      method: "OPTIONS",
      url: "/api/scans/abc",
      headers: { origin: "https://shop.test", "access-control-request-method": "DELETE", "access-control-request-headers": "authorization" },
    });
    expect(res.headers["access-control-allow-methods"]).toContain("DELETE");
    expect(res.headers["access-control-allow-origin"]).toBe("https://shop.test");
  });
});

describe("the two budgets", () => {
  it("gives a SQLite read a far larger allowance than a browser render", async () => {
    const key = await mintKey("budget@t.invalid");
    const read = await app.inject({ method: "GET", url: "/api/scans", headers: auth(key) });
    expect(Number(read.headers["x-ratelimit-limit"])).toBe(120);
    const scan = await app.inject({ method: "POST", url: "/api/scan", payload: { url: "not a url" } });
    expect(Number(scan.headers["x-ratelimit-limit"])).toBe(5);
  });
});

describe("triage", () => {
  it("records a decision and attaches it to the next scan of that site", async () => {
    const key = await mintKey("triage@t.invalid");
    const bad = await app.inject({ method: "POST", url: "/api/findings/state", headers: auth(key), payload: { origin: "https://tr.test", fingerprint: "nope", state: "ignored", decidedBy: "T" } });
    expect(bad.statusCode).toBe(400);
    const ok = await app.inject({ method: "POST", url: "/api/findings/state", headers: auth(key), payload: { origin: "https://tr.test", fingerprint: "0123456789abcdef", state: "false-positive", note: "Decorative.", decidedBy: "T" } });
    expect(ok.statusCode).toBe(200);
    const list = await app.inject({ method: "GET", url: "/api/findings/state?origin=https://tr.test/any/page", headers: auth(key) });
    expect(list.json().states).toHaveLength(1);
    expect(list.json().states[0].state).toBe("false-positive");
  });
});

describe("schedules", () => {
  it("refuses a private address, accepts a public one, and lists what it will do", async () => {
    const key = await mintKey("sched@t.invalid");
    const priv = await app.inject({ method: "POST", url: "/api/schedules", headers: auth(key), payload: { url: "http://127.0.0.1:3000", everyHours: 24 } });
    expect(priv.statusCode).toBe(400);
    const ok = await app.inject({ method: "POST", url: "/api/schedules", headers: auth(key), payload: { url: "https://example.com", everyHours: 24, notifyEmail: "o@t.invalid" } });
    expect(ok.statusCode).toBe(200);
    const id = ok.json().schedule.id;
    const list = await app.inject({ method: "GET", url: "/api/schedules", headers: auth(key) });
    expect(list.json().schedules).toHaveLength(1);
    expect(list.json().scheduler).toHaveProperty("enabled");
    const off = await app.inject({ method: "POST", url: `/api/schedules/${id}/enabled`, headers: auth(key), payload: { enabled: false } });
    expect(off.json().schedule.enabled).toBe(false);
    expect((await app.inject({ method: "DELETE", url: `/api/schedules/${id}`, headers: auth(key) })).statusCode).toBe(200);
    expect((await app.inject({ method: "DELETE", url: `/api/schedules/${id}`, headers: auth(key) })).statusCode).toBe(404);
  });
});

describe("a site with both an audit and a scan", () => {
  it("asks the questions from whichever is newer", async () => {
    const key = await mintKey("both@t.invalid");
    // The audit's table has one more open row than the page's.
    await app.inject({ method: "POST", url: "/api/scans", headers: auth(key), payload: report("https://both.test/page") });
    const { saveAudit } = await import("../src/storage/audits.js");
    const me = await app.inject({ method: "GET", url: "/api/account", headers: auth(key) });
    const r = report("https://both.test/") as ReturnType<typeof report>;
    saveAudit(me.json().account.id, {
      entryUrl: "https://both.test/",
      scannedAt: new Date(Date.now() + 1000).toISOString(),
      pagesScanned: 3,
      pagesFailed: 0,
      averageScore: 70,
      pages: [],
      siteWide: [],
      consistency: [],
      conformance: {
        ...r.conformance,
        needsReview: 2,
        total: 3,
        criteria: [
          ...r.conformance.criteria,
          { id: "1.4.5", name: "Images of Text", level: "AA", coverage: "manual", plain: "Is text real text?", failing: "f", status: "needs-review", findingCount: 0 },
        ],
      },
    } as never);
    const q = await app.inject({ method: "GET", url: "/api/verdicts/questions?origin=https://both.test", headers: auth(key) });
    expect(q.json().fromScan.kind).toBe("audit");
    expect(q.json().open).toBe(2);
  });
});

describe("running a schedule by hand", () => {
  it("refuses a paused schedule rather than answering 200 and doing nothing", async () => {
    const key = await mintKey("paused@t.invalid");
    const made = await app.inject({ method: "POST", url: "/api/schedules", headers: auth(key), payload: { url: "https://example.com", everyHours: 24, notifyEmail: "o@t.invalid" } });
    const id = made.json().schedule.id;
    // The server under test has no mail configured, and says so at creation.
    expect(made.json().warnings?.some((w: string) => /Mail is not configured/.test(w))).toBe(true);
    await app.inject({ method: "POST", url: `/api/schedules/${id}/enabled`, headers: auth(key), payload: { enabled: false } });
    const run = await app.inject({ method: "POST", url: `/api/schedules/${id}/run`, headers: auth(key) });
    expect(run.statusCode).toBe(409);
  });
});

/** A schedule of this account, written straight to storage: the create route
 *  looks its address up, and a test must not need a name server. */
async function storedSchedule(key: string, input: { everyHours?: number; notifyEmail?: string; notifyWebhook?: string } = {}) {
  const { createSchedule } = await import("../src/storage/schedules.js");
  const me = await app.inject({ method: "GET", url: "/api/account", headers: auth(key) });
  return createSchedule(me.json().account.id, { url: "https://sched.test/", everyHours: 24, ...input });
}

describe("changing a schedule", () => {
  // A public address written as numbers, which the guard passes unasked.
  const HOOK = "https://93.184.215.14/hook/topsecretvalue";
  const change = (key: string, id: string, payload: unknown) =>
    app.inject({ method: "POST", url: `/api/schedules/${id}`, headers: auth(key), payload: payload as object });

  it("changes what is sent and leaves the rest as it was", async () => {
    const key = await mintKey("change@t.invalid");
    const { schedule } = await storedSchedule(key, { notifyEmail: "o@t.invalid" });
    const id = schedule!.id;

    const hours = await change(key, id, { everyHours: 168 });
    expect(hours.statusCode).toBe(200);
    expect(hours.json().schedule).toMatchObject({ id, everyHours: 168, notifyEmail: "o@t.invalid", notifyWebhook: null });
    // Same warning as creation: this server has no mail.
    expect(hours.json().warnings?.some((w: string) => /Mail is not configured/.test(w))).toBe(true);

    const hook = await change(key, id, { notifyWebhook: HOOK });
    expect(hook.statusCode).toBe(200);
    expect(hook.json().webhookSecret).toMatch(/^[0-9a-f]{48}$/);
    expect(hook.json().schedule.everyHours).toBe(168);
    expect(hook.body).not.toContain("topsecret");

    const cleared = await change(key, id, { notifyEmail: null, notifyWebhook: null });
    expect(cleared.json().schedule).toMatchObject({ notifyEmail: null, notifyWebhook: null, everyHours: 168 });
    expect(cleared.json().webhookSecret).toBeUndefined();
  });

  it("holds each field to the rules creation holds it to", async () => {
    const key = await mintKey("changebad@t.invalid");
    const id = (await storedSchedule(key)).schedule!.id;
    for (const payload of [
      {},
      { everyHours: 0 },
      { everyHours: 1.5 },
      { notifyEmail: "not an address" },
      { notifyWebhook: "http://93.184.215.14/hook" },
      // The guard's own case: an address inside the server's network.
      { notifyWebhook: "https://127.0.0.1/hook" },
      { notifyWebhook: "https://169.254.169.254/latest" },
      // Not changeable here, so refused and not dropped behind a 200.
      { url: "https://elsewhere.test/" },
      { everyHours: 48, enabled: false },
    ]) {
      expect((await change(key, id, payload)).statusCode, JSON.stringify(payload)).toBe(400);
    }
    const list = await app.inject({ method: "GET", url: "/api/schedules", headers: auth(key) });
    expect(list.json().schedules[0]).toMatchObject({ everyHours: 24, notifyEmail: null, notifyWebhook: null });
  });

  it("is refused without a key and unknown to another account", async () => {
    const mine = await mintKey("changemine@t.invalid");
    const theirs = await mintKey("changetheirs@t.invalid");
    const id = (await storedSchedule(mine)).schedule!.id;
    expect((await app.inject({ method: "POST", url: `/api/schedules/${id}`, payload: { everyHours: 48 } })).statusCode).toBe(401);
    expect((await change(theirs, id, { everyHours: 48 })).statusCode).toBe(404);
    expect((await change(mine, "no-such-id", { everyHours: 48 })).statusCode).toBe(404);
    const list = await app.inject({ method: "GET", url: "/api/schedules", headers: auth(mine) });
    expect(list.json().schedules[0].everyHours).toBe(24);
  });
});

describe("the history of one page", () => {
  it("is listed by its address, while the origin still lists the site", async () => {
    const key = await mintKey("page@t.invalid");
    for (const [path, score] of [["/", 90], ["/pricing", 60], ["/pricing/", 65]] as const) {
      await app.inject({ method: "POST", url: "/api/scans", headers: auth(key), payload: report(`https://pg.test${path}`, score) });
    }
    const get = async (query: string) => (await app.inject({ method: "GET", url: `/api/scans?${query}`, headers: auth(key) })).json().scans;
    const site = await get(`origin=${encodeURIComponent("https://pg.test")}`);
    expect(site.map((s: { scoreChange?: number }) => s.scoreChange)).toEqual([5, undefined, undefined]);
    const page = await get(`url=${encodeURIComponent("https://pg.test/pricing")}`);
    expect(page.map((s: { score: number }) => s.score)).toEqual([65, 60]);
  });

  it("takes no site audit in among the page scans", async () => {
    const key = await mintKey("noaudit@t.invalid");
    const res = await app.inject({
      method: "POST",
      url: "/api/scans",
      headers: auth(key),
      payload: { entryUrl: "https://na.test/", scannedAt: new Date().toISOString(), pagesScanned: 2, pagesFailed: 0, averageScore: 50, pages: [], siteWide: [], consistency: [] },
    });
    expect(res.statusCode).toBe(400);
    expect((await app.inject({ method: "GET", url: "/api/scans", headers: auth(key) })).json().scans).toHaveLength(0);
  });
});

describe("the account export", () => {
  it("holds all six kinds of record, and no secret", async () => {
    const key = await mintKey("export@t.invalid");
    const { saveAudit } = await import("../src/storage/audits.js");
    const me = await app.inject({ method: "GET", url: "/api/account", headers: auth(key) });
    const { webhookSecret } = await storedSchedule(key, { notifyWebhook: "https://hooks.slack.com/services/T1/B1/topsecretvalue" });
    expect(webhookSecret).toBeTruthy();
    await app.inject({ method: "POST", url: "/api/scans", headers: auth(key), payload: report("https://ex.test/") });
    saveAudit(me.json().account.id, {
      entryUrl: "https://ex.test/", scannedAt: new Date().toISOString(), pagesScanned: 2, pagesFailed: 0, averageScore: 55, pages: [], siteWide: [], consistency: [],
    } as never);
    await app.inject({ method: "POST", url: "/api/verdicts", headers: auth(key), payload: { origin: "https://ex.test", criterion: "1.2.2", status: "supports", decidedBy: "T" } });
    // Decided twice: the first decision is part of the record.
    for (const state of ["ignored", "open"]) {
      await app.inject({ method: "POST", url: "/api/findings/state", headers: auth(key), payload: { origin: "https://ex.test", fingerprint: "0123456789abcdef", state, decidedBy: "T" } });
    }

    const exp = await app.inject({ method: "GET", url: "/api/account/export", headers: auth(key) });
    const body = exp.json();
    expect(body.keys).toHaveLength(1);
    expect(body.scans).toHaveLength(1);
    expect(body.verdicts).toHaveLength(1);
    expect(body.audits.map((a: { entryUrl: string }) => a.entryUrl)).toEqual(["https://ex.test/"]);
    expect(body.findingDecisions.map((d: { state: string }) => d.state)).toEqual(["open", "ignored"]);
    expect(body.schedules).toHaveLength(1);
    expect(body.schedules[0].url).toBe("https://sched.test/");
    expect(exp.body).not.toContain(webhookSecret!);
    expect(exp.body).not.toContain("topsecret");
    expect(exp.body).not.toContain(key);
  });
});

