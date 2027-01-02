import { describe, it, expect, beforeAll } from "vitest";
import type { ScanFailedAlert } from "../src/services/notify/webhook.js";

const alert: ScanFailedAlert = { event: "scan.failed", url: "https://shop.test/", error: "The site did not answer. It may be down.", failures: 2 };

describe("the email that a schedule keeps failing", () => {
  let mail: typeof import("../src/services/notify/failureEmail.js");
  beforeAll(async () => {
    process.env.MAIL_API_KEY = "test-mail-key";
    process.env.MAIL_FROM = "scanner@test.invalid";
    mail = await import("../src/services/notify/failureEmail.js");
  });

  it("says the site could not be scanned and why, and gives no score", async () => {
    let sent: { to: string[]; subject: string; text: string } | undefined;
    const fetcher = (async (_url: string, init?: RequestInit) => {
      sent = JSON.parse(String(init!.body));
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    expect(await mail.sendFailureEmail("o@test.invalid", alert, fetcher)).toEqual({ ok: true });
    expect(sent!.to).toEqual(["o@test.invalid"]);
    expect(sent!.subject).toContain("could not be scanned");
    expect(sent!.text).toContain("Reason: The site did not answer. It may be down.");
    expect(sent!.text).toContain("This says nothing about how accessible the site is.");
    expect(`${sent!.subject} ${sent!.text}`).not.toMatch(/score|worse|\/100/i);
  });

  it("reports a refusal and an outage as undelivered", async () => {
    const answering = (status: number) => (async () => new Response("", { status })) as unknown as typeof fetch;
    expect(await mail.sendFailureEmail("o@test.invalid", alert, answering(422))).toEqual({ ok: false, reason: "rejected" });
    expect(await mail.sendFailureEmail("o@test.invalid", alert, answering(500))).toEqual({ ok: false, reason: "failed" });
    const down = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
    expect(await mail.sendFailureEmail("o@test.invalid", alert, down)).toEqual({ ok: false, reason: "failed" });
  });
});
