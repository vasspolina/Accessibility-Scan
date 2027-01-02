import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * The scheduler's tick, with the scan and the mail injected. What is
 * tested is the decision: when a run is due, what "worse" means, whether
 * someone is told, and that a failing schedule moves on rather than
 * blocking the pool every minute.
 */
let dir: string;
let accounts: typeof import("../src/storage/accounts.js");
let schedules: typeof import("../src/storage/schedules.js");
let scheduler: typeof import("../src/services/scheduler.js");

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "a11y-sched-"));
  process.env.DB_PATH = join(dir, "s.db");
  accounts = await import("../src/storage/accounts.js");
  schedules = await import("../src/storage/schedules.js");
  scheduler = await import("../src/services/scheduler.js");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const report = (url: string, score: number, prints: string[]) =>
  ({
    url,
    scannedAt: new Date().toISOString(),
    score,
    summary: { critical: 0, serious: prints.length, moderate: 0, minor: 0, total: prints.length },
    categorySummary: { accessibility: prints.length, designClarity: 0, darkPattern: 0 },
    findings: prints.map((p) => ({
      id: p, source: "automated", severity: "serious", category: "accessibility", selector: "x", description: "d", suggestedFix: "f", fingerprint: p,
    })),
    meta: { axeVersion: "4", renderTimeMs: 1, aiReviewTimeMs: 0, aiReviewStatus: "skipped_no_key" },
  }) as never;

describe("a scheduled scan", () => {
  it("runs when due, saves, and does not write to anyone on a first or unchanged run", async () => {
    const a = accounts.createAccount("s1@test.invalid");
    const { schedule } = schedules.createSchedule(a.id, { url: "https://s1.test/", everyHours: 24, notifyEmail: "o@test.invalid" });
    const mails: string[] = [];
    const mailer = async (to: string, _r: unknown, subject?: string) => { mails.push(subject ?? ""); return { ok: true }; };

    const first = await scheduler.tick(async (u) => report(u, 80, ["aaaaaaaaaaaaaaaa"]), mailer);
    expect(first?.ok).toBe(true);
    expect(first?.scoreChange).toBeNull();
    expect(mails).toHaveLength(0);
    const after = schedules.getSchedule(a.id, schedule!.id)!;
    expect(after.lastScore).toBe(80);
    expect(after.lastScanId).toBeTruthy();
    // Not due again until the interval has passed.
    expect(await scheduler.tick(async (u) => report(u, 80, []), mailer)).toBeNull();

    // Same again, a day later: nothing to say.
    const later = new Date(Date.now() + 25 * 3_600_000);
    const second = await scheduler.tick(async (u) => report(u, 80, ["aaaaaaaaaaaaaaaa"]), mailer, later);
    expect(second?.ok).toBe(true);
    expect(second?.scoreChange).toBe(0);
    expect(second?.newFindings).toBe(0);
    expect(mails).toHaveLength(0);
  });

  it("writes when the site got worse — a lower score or a finding it did not have", async () => {
    const a = accounts.createAccount("s2@test.invalid");
    schedules.createSchedule(a.id, { url: "https://s2.test/", everyHours: 1, notifyEmail: "o@test.invalid" });
    const mails: string[] = [];
    const mailer = async (_to: string, _r: unknown, subject?: string) => { mails.push(subject ?? ""); return { ok: true }; };
    await scheduler.tick(async (u) => report(u, 80, ["aaaaaaaaaaaaaaaa"]), mailer);
    const t2 = new Date(Date.now() + 2 * 3_600_000);
    const out = await scheduler.tick(async (u) => report(u, 70, ["aaaaaaaaaaaaaaaa", "bbbbbbbbbbbbbbbb"]), mailer, t2);
    expect(out?.notified).toBe(true);
    expect(out?.newFindings).toBe(1);
    expect(mails[0]).toContain("got worse");
    expect(mails[0]).toContain("80 → 70");
    expect(mails[0]).toContain("1 new finding");
  });

  it("alerts the webhook when worse, even with no email, and never shows the hook back", async () => {
    const a = accounts.createAccount("s4@test.invalid");
    const hookUrl = "https://hooks.slack.com/services/T1/B1/topsecretvalue";
    const made = schedules.createSchedule(a.id, { url: "https://s4.test/", everyHours: 1, notifyWebhook: hookUrl });
    expect(made.webhookSecret).toMatch(/^[0-9a-f]{48}$/);
    expect(made.schedule!.notifyWebhook).not.toContain("topsecret");
    expect(JSON.stringify(schedules.listSchedules(a.id))).not.toContain("topsecret");
    const sent: Array<{ url: string; secret?: string | null; newFindings: number }> = [];
    const hook = async (url: string, alert: { newFindings: number }, secret?: string | null) => {
      sent.push({ url, secret, newFindings: alert.newFindings });
      return { ok: true };
    };
    const noMail = async () => ({ ok: true });
    await scheduler.tick(async (u) => report(u, 80, ["cccccccccccccccc"]), noMail, new Date(), hook);
    expect(sent).toHaveLength(0);
    const later = new Date(Date.now() + 2 * 3_600_000);
    const out = await scheduler.tick(async (u) => report(u, 80, ["cccccccccccccccc", "dddddddddddddddd"]), noMail, later, hook);
    expect(out?.webhooked).toBe(true);
    expect(out?.notified).toBe(false);
    expect(sent[0]).toEqual({ url: hookUrl, secret: made.webhookSecret, newFindings: 1 });
  });

  it("records a failure and moves on rather than retrying every tick", async () => {
    const a = accounts.createAccount("s3@test.invalid");
    const { schedule } = schedules.createSchedule(a.id, { url: "https://dead.test/", everyHours: 6 });
    const out = await scheduler.tick(async () => { throw new Error("Could not load the page"); }, async () => ({ ok: true }));
    expect(out?.ok).toBe(false);
    const after = schedules.getSchedule(a.id, schedule!.id)!;
    expect(after.lastError).toContain("Could not load");
    expect(new Date(after.nextRunAt).getTime()).toBeGreaterThan(Date.now() + 5 * 3_600_000);
  });
});

describe("a schedule that keeps failing", () => {
  type Alert = { event: string; url: string; error: string; failures: number };
  const HOUR = 3_600_000;
  const noMail = async () => ({ ok: true });
  // The account is told by both channels; `delivered` says whether they took it.
  const channels = () => {
    const sent: Array<{ by: "mail" | "hook"; alert: Alert }> = [];
    const state = { delivered: true };
    return {
      sent,
      state,
      hook: async (_url: string, alert: unknown) => { sent.push({ by: "hook", alert: alert as Alert }); return { ok: state.delivered }; },
      mailer: async (_to: string, alert: unknown) => { sent.push({ by: "mail", alert: alert as Alert }); return { ok: state.delivered }; },
    };
  };
  const failing = async () => { throw new Error("page.goto: net::ERR_CERT_DATE_INVALID at https://f.test/\nCall log:\n  - navigating"); };

  /** One schedule of its own, due every hour from `start`, run by hand. */
  const setUp = (email: string, start: number) => {
    const a = accounts.createAccount(email);
    const { schedule } = schedules.createSchedule(a.id, {
      url: `https://${email.split("@")[0]}.test/`, everyHours: 1, notifyEmail: "o@test.invalid", notifyWebhook: "https://ci.example.com/hook",
    });
    const c = channels();
    let hour = start;
    const run = (runner: () => Promise<never>) => scheduler.tick(runner, noMail, new Date(Date.now() + (hour += 2) * HOUR), c.hook, c.mailer);
    return { ...c, run, row: () => schedules.getSchedule(a.id, schedule!.id)!, stop: () => schedules.deleteSchedule(a.id, schedule!.id) };
  };

  // The schedules made above would come due as the clock moves on.
  beforeAll(async () => {
    const { getDb } = await import("../src/storage/db.js");
    getDb()!.exec("DELETE FROM schedules");
  });

  it("says nothing after one failure, tells both channels after two, and then stays quiet", async () => {
    const s = setUp("fail1@test.invalid", 0);
    const first = await s.run(failing);
    expect(first).toMatchObject({ ok: false, failures: 1 });
    expect(s.sent).toHaveLength(0);

    const second = await s.run(failing);
    expect(second).toMatchObject({ ok: false, failures: 2, notified: true, webhooked: true });
    expect(s.sent.map((x) => x.by).sort()).toEqual(["hook", "mail"]);
    expect(s.sent[0].alert).toEqual({
      event: "scan.failed",
      url: "https://fail1.test/",
      // The browser's code, and nothing else of its error.
      error: "Couldn't load or scan the page (net::ERR_CERT_DATE_INVALID)",
      failures: 2,
    });
    expect(s.row().failureAlertedAt).toBeTruthy();

    await s.run(failing);
    await s.run(failing);
    expect(s.sent).toHaveLength(2);
    expect(s.row().failureCount).toBe(4);
    s.stop();
  });

  it("starts again once a run has worked", async () => {
    const s = setUp("fail2@test.invalid", 100);
    await s.run(failing);
    await s.run(failing);
    expect(s.sent).toHaveLength(2);
    await s.run(async () => report("https://fail2.test/", 80, []));
    expect(s.row()).toMatchObject({ failureCount: 0, failureAlertedAt: null, lastError: null });
    await s.run(failing);
    expect(s.sent).toHaveLength(2);
    await s.run(failing);
    expect(s.sent).toHaveLength(4);
    s.stop();
  });

  it("keeps an alert nobody received and sends it with the next failure", async () => {
    const s = setUp("fail3@test.invalid", 200);
    s.state.delivered = false;
    await s.run(failing);
    const second = await s.run(failing);
    expect(second).toMatchObject({ notified: false, webhooked: false });
    expect(s.row().failureAlertedAt).toBeNull();
    s.state.delivered = true;
    await s.run(failing);
    await s.run(failing);
    // Twice to each channel: the attempt that failed and the one that worked.
    expect(s.sent).toHaveLength(4);
    expect(s.sent[3].alert.failures).toBe(3);
    s.stop();
  });

  it("keeps a fault of this server's own out of the alert", async () => {
    const s = setUp("fail5@test.invalid", 400);
    const broken = async () => { throw new Error("browserType.launch: Executable doesn't exist at /srv/app/private/chrome"); };
    await s.run(broken);
    await s.run(broken);
    expect(s.sent[0].alert.error).toBe("Couldn't load or scan the page");
    s.stop();
  });

  it("gives the reason in the scan's own words where it has them", async () => {
    const { SiteBlockedError } = await import("../src/services/render/renderPage.js");
    const { failureSentences } = await import("../src/services/notify/webhook.js");
    const s = setUp("fail4@test.invalid", 300);
    const refused = async () => { throw new SiteBlockedError("fail4.test", { kind: "refused", status: 403 }); };
    await s.run(refused);
    await s.run(refused);
    const { alert } = s.sent[0];
    expect(alert.error).toContain("fail4.test refused our scanner (HTTP 403)");
    // That reason already says it is no result; the alert says it once.
    expect(failureSentences(alert as never).join(" ").match(/nothing about how accessible/g)).toHaveLength(1);
    s.stop();
  });
});

describe("a schedule changed while it exists", () => {
  it("counts a new interval from the last run, and leaves a run that is due alone", async () => {
    const a = accounts.createAccount("change1@test.invalid");
    const id = schedules.createSchedule(a.id, { url: "https://c1.test/", everyHours: 168 }).schedule!.id;
    // Never run: still due now, whatever the interval becomes.
    const due = schedules.getSchedule(a.id, id)!.nextRunAt;
    expect(schedules.updateSchedule(a.id, id, { everyHours: 24 }).schedule!.nextRunAt).toBe(due);

    const ran = new Date("2030-01-01T00:00:00.000Z");
    schedules.markRun(id, { scanId: "x", score: 80 }, ran);
    const in3h = new Date("2030-01-01T03:00:00.000Z");
    expect(schedules.updateSchedule(a.id, id, { everyHours: 6 }, in3h).schedule!.nextRunAt).toBe("2030-01-01T06:00:00.000Z");
    // Six hours after a run ten hours ago is past: it runs now.
    schedules.updateSchedule(a.id, id, { everyHours: 168 }, in3h);
    const in10h = new Date("2030-01-01T10:00:00.000Z");
    expect(schedules.updateSchedule(a.id, id, { everyHours: 6 }, in10h).schedule!.nextRunAt).toBe(in10h.toISOString());
    schedules.deleteSchedule(a.id, id);
  });

  it("gives a new webhook a new secret, and the same one its old secret", () => {
    const a = accounts.createAccount("change2@test.invalid");
    const first = "https://ci.example.com/one";
    const made = schedules.createSchedule(a.id, { url: "https://c2.test/", everyHours: 24, notifyEmail: "o@test.invalid", notifyWebhook: first });
    const id = made.schedule!.id;
    const same = schedules.updateSchedule(a.id, id, { notifyWebhook: first });
    expect(same.webhookSecret).toBeUndefined();
    expect(schedules.scheduleSecrets(a.id, id)!.webhookSecret).toBe(made.webhookSecret);

    const moved = schedules.updateSchedule(a.id, id, { notifyWebhook: "https://ci.example.com/two" });
    expect(moved.webhookSecret).toMatch(/^[0-9a-f]{48}$/);
    expect(moved.webhookSecret).not.toBe(made.webhookSecret);
    // What was not named has not moved.
    expect(moved.schedule).toMatchObject({ everyHours: 24, notifyEmail: "o@test.invalid" });

    const none = schedules.updateSchedule(a.id, id, { notifyWebhook: null, notifyEmail: null });
    expect(none.schedule).toMatchObject({ notifyWebhook: null, notifyEmail: null });
    expect(schedules.scheduleSecrets(a.id, id)).toMatchObject({ webhookUrl: null, webhookSecret: null });
    schedules.deleteSchedule(a.id, id);
  });
});

describe("the scheduler's own state", () => {
  // It goes to every account that lists its schedules.
  it("says nothing about a run, which may be another account's", () => {
    expect(Object.keys(scheduler.schedulerStatus()).sort()).toEqual(["enabled", "lastTickAt", "mail", "running", "tickSeconds"]);
  });
});
