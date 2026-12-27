import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * The storage layer, exercised against a real database file.
 *
 * Not a mock, and deliberately. Every rule these modules enforce — a key that
 * only ever exists as a hash, a verdict that supersedes rather than
 * overwrites, an account that cannot see another's rows — is enforced in SQL
 * or in a query's WHERE clause, and a mocked db would test the mock.
 *
 * The file is thrown away afterwards. It has to be a file rather than
 * ":memory:" because one test restarts the process's handle to prove the
 * data survives it.
 */

let dir: string;
let accounts: typeof import("../src/storage/accounts.js");
let scans: typeof import("../src/storage/scans.js");
let audits: typeof import("../src/storage/audits.js");
let verdicts: typeof import("../src/storage/verdicts.js");
let db: typeof import("../src/storage/db.js");

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "a11y-storage-"));
  process.env.DB_PATH = join(dir, "test.db");
  process.env.DB_DURABLE = "false";
  // Low enough to reach, and no lower than the five scans the window case
  // below keeps of one site.
  process.env.SCANS_PER_SITE_MAX = "5";
  db = await import("../src/storage/db.js");
  accounts = await import("../src/storage/accounts.js");
  scans = await import("../src/storage/scans.js");
  audits = await import("../src/storage/audits.js");
  verdicts = await import("../src/storage/verdicts.js");
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

function report(url: string, score: number, criteria: unknown[] = []) {
  return {
    url,
    scannedAt: new Date().toISOString(),
    score,
    summary: { critical: 0, serious: 0, moderate: 0, minor: 0, total: 0 },
    categorySummary: { accessibility: 0, designClarity: 0, darkPattern: 0 },
    findings: [],
    conformance: {
      standard: "WCAG 2.1 Level AA (EN 301 549)",
      failed: 0,
      noIssuesFound: 0,
      needsReview: criteria.length,
      notMeasured: 0,
      total: criteria.length,
      failedByLevel: { A: 0, AA: 0 },
      criteria,
    },
  } as never;
}

function audit(entryUrl: string, averageScore: number, scannedAt = new Date().toISOString()) {
  return { entryUrl, scannedAt, pagesScanned: 2, pagesFailed: 0, averageScore, pages: [], siteWide: [], consistency: [] } as never;
}

describe("storage, when a deployer has configured it", () => {
  it("reports itself configured but not durable unless the deployer says so", () => {
    const status = db.storageStatus();
    expect(status.configured).toBe(true);
    // The distinction the module refuses to blur: storage that works
    // perfectly and vanishes at the next deploy is not durable storage.
    expect(status.durable).toBe(false);
  });
});

describe("accounts and API keys", () => {
  it("shows a key exactly once and keeps only its hash", () => {
    const account = accounts.createAccount("one@test.invalid", "One");
    const created = accounts.createApiKey(account.id, "ci");
    expect(created.key).toMatch(/^ascan_/);

    // The listing a person sees later: enough to recognise the key, never
    // enough to use it.
    const listed = accounts.listApiKeys(account.id);
    expect(listed).toHaveLength(1);
    expect(JSON.stringify(listed)).not.toContain(created.key);

    expect(accounts.accountForKey(created.key)?.id).toBe(account.id);
  });

  it("refuses a wrong key, a revoked key, and no key at all", () => {
    const account = accounts.createAccount("two@test.invalid");
    const created = accounts.createApiKey(account.id, "ci");

    expect(accounts.accountForKey("ascan_not_a_real_key")).toBeNull();
    expect(accounts.accountForKey(null)).toBeNull();
    expect(accounts.accountForKey("")).toBeNull();

    expect(accounts.revokeApiKey(account.id, created.id)).toBe(true);
    expect(accounts.accountForKey(created.key)).toBeNull();
    // Revoking twice is not a success the second time — otherwise a caller
    // cannot tell "revoked it" from "there was nothing there".
    expect(accounts.revokeApiKey(account.id, created.id)).toBe(false);
  });

  it("will not let one account revoke another's key", () => {
    const mine = accounts.createAccount("mine@test.invalid");
    const theirs = accounts.createAccount("theirs@test.invalid");
    const key = accounts.createApiKey(theirs.id, "ci");
    expect(accounts.revokeApiKey(mine.id, key.id)).toBe(false);
    expect(accounts.accountForKey(key.key)?.id).toBe(theirs.id);
  });

  it("parses a bearer header and nothing else", () => {
    expect(accounts.bearerFrom("Bearer ascan_abc")).toBe("ascan_abc");
    expect(accounts.bearerFrom("bearer ascan_abc")).toBe("ascan_abc");
    expect(accounts.bearerFrom("ascan_abc")).toBeUndefined();
    expect(accounts.bearerFrom(undefined)).toBeUndefined();
  });
});

describe("scan history", () => {
  it("keeps scans per account and reports the change since the previous one", () => {
    const account = accounts.createAccount("history@test.invalid");
    scans.saveScan(account.id, report("https://a.test/one", 70));
    scans.saveScan(account.id, report("https://a.test/one", 82));

    const list = scans.listScans(account.id, {});
    expect(list).toHaveLength(2);
    // Newest first, and the newest is +12 on the same page.
    expect(list[0].score).toBe(82);
    expect(list[0].scoreChange).toBe(12);
    // Nothing came before the first one, so it carries no change at all —
    // zero would read as "no movement", which is a different fact.
    expect(list[1].scoreChange).toBeUndefined();
  });

  it("does not show one account another's history", () => {
    const mine = accounts.createAccount("a@test.invalid");
    const theirs = accounts.createAccount("b@test.invalid");
    const id = scans.saveScan(theirs.id, report("https://secret.test/", 50));
    expect(scans.listScans(mine.id, {})).toHaveLength(0);
    expect(scans.getScan(mine.id, id)).toBeNull();
    expect(scans.deleteScan(mine.id, id)).toBe(false);
    expect(scans.getScan(theirs.id, id)?.score).toBe(50);
  });

  it("survives the handle being closed and reopened", () => {
    const account = accounts.createAccount("durable@test.invalid");
    scans.saveScan(account.id, report("https://kept.test/", 61));
    db.closeDb();
    expect(scans.listScans(account.id, {})[0].score).toBe(61);
  });
});

describe("verdicts — the human half of the report", () => {
  const site = "https://verdicts.test/some/page";

  it("refuses a criterion no report can read", () => {
    const account = accounts.createAccount("v1@test.invalid");
    const { verdict, error } = verdicts.recordVerdict(account.id, {
      origin: site,
      criterion: "9.9.9",
      status: "supports",
      decidedBy: "Tester",
    });
    expect(verdict).toBeUndefined();
    expect(error).toContain("9.9.9");
  });

  it("refuses a verdict nobody signed", () => {
    const account = accounts.createAccount("v2@test.invalid");
    const { error } = verdicts.recordVerdict(account.id, {
      origin: site,
      criterion: "1.2.2",
      status: "supports",
      decidedBy: "   ",
    });
    expect(error).toContain("decidedBy");
  });

  it("holds for the whole site, not for one page", () => {
    const account = accounts.createAccount("v3@test.invalid");
    verdicts.recordVerdict(account.id, {
      origin: site,
      criterion: "1.2.2",
      status: "not-applicable",
      decidedBy: "Tester",
    });
    // Asked again about a different page of the same site, the answer is
    // already on file — which is the entire reason it is worth recording.
    const found = verdicts.latestVerdict(account.id, "https://verdicts.test/another", "1.2.2");
    expect(found?.status).toBe("not-applicable");
  });

  it("supersedes rather than overwrites, keeping who said what and when", () => {
    const account = accounts.createAccount("v4@test.invalid");
    const first = verdicts.recordVerdict(account.id, {
      origin: site,
      criterion: "1.2.2",
      status: "does-not-support",
      decidedBy: "First",
    }).verdict!;
    const second = verdicts.recordVerdict(account.id, {
      origin: site,
      criterion: "1.2.2",
      status: "supports",
      note: "Captions added.",
      decidedBy: "Second",
    }).verdict!;

    expect(second.supersedes).toBe(first.id);
    const history = verdicts.verdictHistory(account.id, site, "1.2.2");
    expect(history).toHaveLength(2);
    // The old decision is still readable. An accessibility statement is a
    // document people rely on; its history is part of it.
    expect(history.map((v) => v.decidedBy)).toContain("First");
    expect(verdicts.verdictsForSite(account.id, site)).toHaveLength(1);
    expect(verdicts.verdictsForSite(account.id, site)[0].decidedBy).toBe("Second");
  });

  it("asks only what the scan could not decide, and shrinks as it is answered", () => {
    const account = accounts.createAccount("v5@test.invalid");
    const criteria = [
      { id: "1.1.1", name: "Non-text Content", level: "A" as const, status: "no-issues-found", plain: "Do images have a description?" },
      { id: "1.2.2", name: "Captions", level: "A" as const, status: "needs-review", plain: "Do your videos have captions?" },
      { id: "1.4.3", name: "Contrast", level: "AA" as const, status: "failed", plain: "Is the text readable?" },
      { id: "2.4.7", name: "Focus Visible", level: "AA" as const, status: "not-measured", plain: "Can you see where you are?", notMeasured: ["keyboard"] },
    ];
    const before = verdicts.guidedQuestions(account.id, site, criteria);
    // A criterion the scan settled either way is not a question.
    expect(before.map((q) => q.criterion).sort()).toEqual(["1.2.2", "2.4.7"]);
    expect(before.every((q) => q.answered === null)).toBe(true);
    // A not-measured row says why, rather than reading like a manual one.
    expect(before.find((q) => q.criterion === "2.4.7")!.whyAsking).toContain("keyboard");

    verdicts.recordVerdict(account.id, { origin: site, criterion: "1.2.2", status: "supports", decidedBy: "Tester" });
    const after = verdicts.guidedQuestions(account.id, site, criteria);
    expect(after.filter((q) => q.answered === null)).toHaveLength(1);
    expect(after.find((q) => q.criterion === "1.2.2")!.answered!.status).toBe("supports");
  });

  it("does not show one account another's verdicts", () => {
    const mine = accounts.createAccount("v6@test.invalid");
    const theirs = accounts.createAccount("v7@test.invalid");
    verdicts.recordVerdict(theirs.id, { origin: site, criterion: "1.2.2", status: "supports", decidedBy: "Them" });
    expect(verdicts.verdictsForSite(mine.id, site)).toHaveLength(0);
    expect(verdicts.latestVerdict(mine.id, site, "1.2.2")).toBeNull();
  });
});

describe("the change since the previous scan", () => {
  it("compares a page with itself, never with another page of the site", () => {
    const account = accounts.createAccount("pages@test.invalid");
    scans.saveScan(account.id, report("https://p.test/", 90));
    scans.saveScan(account.id, report("https://p.test/pricing", 60));
    // /pricing after the home page: a first scan, not a fall of 30.
    expect(scans.listScans(account.id, {})[0].scoreChange).toBeUndefined();
    scans.saveScan(account.id, report("https://p.test/", 92));
    scans.saveScan(account.id, report("https://p.test/pricing", 65));
    // The whole site is still listed, each row against its own page.
    expect(scans.listScans(account.id, { origin: "https://p.test" }).map((s) => s.scoreChange)).toEqual([5, 2, undefined, undefined]);
  });

  it("takes a trailing slash and a fragment for the same page, and a query for another", () => {
    const account = accounts.createAccount("pagekey@test.invalid");
    scans.saveScan(account.id, report("https://k.test/about", 50));
    scans.saveScan(account.id, report("https://k.test/about/#team", 55));
    scans.saveScan(account.id, report("https://k.test/about?id=2", 70));
    expect(scans.listScans(account.id, {}).map((s) => s.scoreChange)).toEqual([undefined, 5, undefined]);
    // One page by its address, however it is written.
    expect(scans.listScans(account.id, { url: "https://k.test/about/" }).map((s) => s.score)).toEqual([55, 50]);
    expect(scans.listScans(account.id, { url: "https://k.test/about?id=2" }).map((s) => s.score)).toEqual([70]);
  });

  it("never compares a page with a site audit that starts on it", () => {
    const account = accounts.createAccount("auditscan@test.invalid");
    scans.saveScan(account.id, report("https://as.test/", 80));
    audits.saveAudit(account.id, audit("https://as.test/", 40));
    scans.saveScan(account.id, report("https://as.test/", 81));
    const list = scans.listScans(account.id, { origin: "https://as.test" });
    expect(list.map((s) => s.scoreChange)).toEqual([1, undefined]);
  });

  it("looks at the whole of a site's history, not just the page returned", () => {
    const account = accounts.createAccount("window@test.invalid");
    for (let i = 0; i < 5; i++) {
      scans.saveScan(account.id, { ...report("https://w.test/p", 50 + i * 5), scannedAt: `2026-08-0${i + 1}T00:00:00.000Z` } as never);
    }
    // Every row in a short window still knows what came before it. This
    // read as "the site's first scan" for the oldest row in the window,
    // which with the default limit meant the fiftieth scan of a site.
    expect(scans.listScans(account.id, { limit: 3 }).map((s) => s.scoreChange)).toEqual([5, 5, 5]);
    // And the genuine first scan still carries no change at all.
    expect(scans.listScans(account.id, {}).at(-1)!.scoreChange).toBeUndefined();
  });

  it("finds a site by any URL on it, not only by its origin", () => {
    const account = accounts.createAccount("originfilter@test.invalid");
    scans.saveScan(account.id, report("https://o.test/pricing", 44));
    // The natural thing for a caller to hold is the URL they scanned. It
    // returned nothing, because the column stores the origin.
    expect(scans.listScans(account.id, { origin: "https://o.test/pricing" })).toHaveLength(1);
    expect(scans.listScans(account.id, { origin: "https://o.test" })).toHaveLength(1);
    expect(scans.listScans(account.id, { origin: "https://elsewhere.test" })).toHaveLength(0);
  });
});

describe("stored site audits", () => {
  it("are held to the same two limits as scans, each on its own count", () => {
    const account = accounts.createAccount("prune@test.invalid");
    const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    // Past the age limit (365 days), then one more than the count (5 here).
    audits.saveAudit(account.id, audit("https://pr.test/", 10, day(400)));
    expect(audits.listAudits(account.id)).toHaveLength(0);
    for (let i = 0; i < 6; i++) audits.saveAudit(account.id, audit("https://pr.test/", 20 + i, day(10 - i)));
    expect(audits.listAudits(account.id).map((a) => a.averageScore)).toEqual([25, 24, 23, 22, 21]);

    // Page scans of the site, and audits of another, push nothing out.
    for (let i = 0; i < 6; i++) scans.saveScan(account.id, report("https://pr.test/", 50 + i));
    audits.saveAudit(account.id, audit("https://other.test/", 77));
    expect(audits.listAudits(account.id, { origin: "https://pr.test" })).toHaveLength(5);
    expect(audits.listAudits(account.id, { origin: "https://other.test" })).toHaveLength(1);
  });

  it("are exported in full, one account's only", () => {
    const mine = accounts.createAccount("auditexport@test.invalid");
    const theirs = accounts.createAccount("auditexport2@test.invalid");
    audits.saveAudit(mine.id, audit("https://x.test/", 61));
    audits.saveAudit(theirs.id, audit("https://y.test/", 62));
    expect(audits.allAudits(mine.id).map((a) => a.entryUrl)).toEqual(["https://x.test/"]);
  });
});

describe("an older database file", () => {
  it("is migrated forward rather than failing on the first new column", async () => {
    // A file at schema version 1: the verdicts table without the columns
    // migration 2 adds. CREATE IF NOT EXISTS is a no-op on it, so without
    // the migration list every INSERT that named page_url would fail — on
    // every existing deployment, silently.
    const { DatabaseSync } = await import("node:sqlite");
    const oldPath = join(dir, "old.db");
    const raw = new DatabaseSync(oldPath);
    raw.exec(`
      CREATE TABLE accounts (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, label TEXT, created_at TEXT NOT NULL);
      CREATE TABLE api_keys (id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), name TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE, prefix TEXT NOT NULL, created_at TEXT NOT NULL, last_used_at TEXT, revoked_at TEXT);
      CREATE TABLE scans (id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), url TEXT NOT NULL, origin TEXT NOT NULL, scanned_at TEXT NOT NULL, score INTEGER NOT NULL, report_json TEXT NOT NULL);
      CREATE TABLE verdicts (id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), origin TEXT NOT NULL, criterion TEXT NOT NULL, status TEXT NOT NULL, note TEXT, evidence TEXT, decided_by TEXT NOT NULL, decided_at TEXT NOT NULL, supersedes TEXT);
      PRAGMA user_version = 1;
    `);
    raw.close();

    db.resetDbForTests();
    process.env.DB_PATH = oldPath;
    // env is parsed once at import; point the module at the old file by
    // re-importing everything against the new path.
    const { resetModules } = await import("vitest").then((m) => ({ resetModules: m.vi.resetModules }));
    resetModules();
    const db2 = await import("../src/storage/db.js");
    const accounts2 = await import("../src/storage/accounts.js");
    const verdicts2 = await import("../src/storage/verdicts.js");

    expect(db2.storageStatus().schemaVersion).toBe(db2.SCHEMA_VERSION);
    const account = accounts2.createAccount("migrated@test.invalid");
    const { verdict, error } = verdicts2.recordVerdict(account.id, {
      origin: "https://m.test",
      criterion: "1.2.2",
      status: "supports",
      decidedBy: "T",
      pageUrl: "https://m.test/about",
    });
    expect(error).toBeUndefined();
    expect(verdict?.pageUrl).toBe("https://m.test/about");

    // Put the rest of the file back on the original database.
    db2.resetDbForTests();
    process.env.DB_PATH = join(dir, "test.db");
    resetModules();
  });
});

describe("a database from the first storage release", () => {
  it("has no user_version at all, and is migrated rather than mistaken for a fresh file", async () => {
    // That release never set PRAGMA user_version, so its files read 0 —
    // exactly like an empty file. Told apart by their tables, not their
    // version. The earlier migration test wrote user_version = 1 by hand
    // and so never exercised this, which is how the bug shipped.
    const { DatabaseSync } = await import("node:sqlite");
    const oldPath = join(dir, "first-release.db");
    const raw = new DatabaseSync(oldPath);
    raw.exec(`
      CREATE TABLE accounts (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, label TEXT, created_at TEXT NOT NULL);
      CREATE TABLE api_keys (id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), name TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE, prefix TEXT NOT NULL, created_at TEXT NOT NULL, last_used_at TEXT, revoked_at TEXT);
      CREATE TABLE scans (id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), url TEXT NOT NULL, origin TEXT NOT NULL, scanned_at TEXT NOT NULL, score INTEGER NOT NULL, report_json TEXT NOT NULL);
      CREATE TABLE verdicts (id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), origin TEXT NOT NULL, criterion TEXT NOT NULL, status TEXT NOT NULL, note TEXT, evidence TEXT, decided_by TEXT NOT NULL, decided_at TEXT NOT NULL, supersedes TEXT);
    `);
    raw.close();

    db.resetDbForTests();
    process.env.DB_PATH = oldPath;
    const { vi } = await import("vitest");
    vi.resetModules();
    const db3 = await import("../src/storage/db.js");
    const accounts3 = await import("../src/storage/accounts.js");
    const verdicts3 = await import("../src/storage/verdicts.js");

    const account = accounts3.createAccount("first@test.invalid");
    const { verdict, error } = verdicts3.recordVerdict(account.id, {
      origin: "https://f.test",
      criterion: "1.2.2",
      status: "supports",
      decidedBy: "T",
      pageUrl: "https://f.test/about",
    });
    expect(error).toBeUndefined();
    expect(verdict?.pageUrl).toBe("https://f.test/about");
    expect(db3.storageStatus().schemaVersion).toBe(db3.SCHEMA_VERSION);

    db3.resetDbForTests();
    process.env.DB_PATH = join(dir, "test.db");
    vi.resetModules();
  });
});

describe("a database from before schedules counted their failures", () => {
  it("starts a schedule that is already failing at one, and a working one at nought", async () => {
    const { DatabaseSync } = await import("node:sqlite");
    const oldPath = join(dir, "v6.db");
    const raw = new DatabaseSync(oldPath);
    raw.exec(`
      CREATE TABLE accounts (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, label TEXT, created_at TEXT NOT NULL);
      CREATE TABLE schedules (id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), url TEXT NOT NULL, every_hours INTEGER NOT NULL, notify_email TEXT, enabled INTEGER NOT NULL DEFAULT 1, next_run_at TEXT NOT NULL, last_run_at TEXT, last_score INTEGER, last_scan_id TEXT, last_error TEXT, created_at TEXT NOT NULL, notify_webhook TEXT, webhook_secret TEXT);
      INSERT INTO accounts VALUES ('a', 'v6@test.invalid', NULL, '2026-01-01T00:00:00.000Z');
      INSERT INTO schedules (id, account_id, url, every_hours, next_run_at, last_error, created_at) VALUES
        ('dead', 'a', 'https://dead.test/', 24, '2026-01-01T00:00:00.000Z', 'Could not load', '2026-01-01T00:00:00.000Z'),
        ('fine', 'a', 'https://fine.test/', 24, '2026-01-01T00:00:00.000Z', NULL, '2026-01-02T00:00:00.000Z');
      PRAGMA user_version = 6;
    `);
    raw.close();

    db.resetDbForTests();
    process.env.DB_PATH = oldPath;
    const { vi } = await import("vitest");
    vi.resetModules();
    const db4 = await import("../src/storage/db.js");
    const schedules4 = await import("../src/storage/schedules.js");
    expect(db4.storageStatus().schemaVersion).toBe(db4.SCHEMA_VERSION);
    expect(schedules4.getSchedule("a", "dead")).toMatchObject({ failureCount: 1, failureAlertedAt: null });
    expect(schedules4.getSchedule("a", "fine")).toMatchObject({ failureCount: 0, failureAlertedAt: null });

    db4.resetDbForTests();
    process.env.DB_PATH = join(dir, "test.db");
    vi.resetModules();
  });
});
