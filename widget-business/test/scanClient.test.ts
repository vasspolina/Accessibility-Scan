import { describe, it, expect, afterEach, vi } from "vitest";
import { auditSite, fetchServerHistory, scanUrl, ScanError, updateSchedule } from "../src/api/scanClient";
import { setLang } from "../src/lib/i18n";

// Retry behaviour is worth pinning down: a wrong call here is invisible in the
// UI and only shows up as a scan that takes three times as long to fail.
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function mockFetch(responses: Array<{ status: number; body: unknown }>) {
  let calls = 0;
  globalThis.fetch = (async () => {
    const next = responses[Math.min(calls, responses.length - 1)];
    calls++;
    return new Response(JSON.stringify(next.body), {
      status: next.status,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  return () => calls;
}

describe("scanUrl retries", () => {
  it("retries a plain gateway error, which usually means a restart", async () => {
    const calls = mockFetch([{ status: 502, body: { error: "bad gateway" } }]);
    await expect(scanUrl("http://api", "https://example.com", false)).rejects.toBeInstanceOf(ScanError);
    expect(calls()).toBe(3);
  });

  // The whole point: a timeout is a real answer about this page. Retrying it
  // spends another full render budget to fail in exactly the same way.
  it("does not retry a render timeout", async () => {
    const calls = mockFetch([
      { status: 504, body: { error: "This page took too long to load, so the check stopped.", timedOut: true } },
    ]);
    await expect(scanUrl("http://api", "https://example.com", false)).rejects.toThrow(/took too long/);
    expect(calls()).toBe(1);
  });

  it("passes the timeout message through rather than a status code", async () => {
    mockFetch([{ status: 504, body: { error: "This page took too long to load.", timedOut: true } }]);
    await expect(scanUrl("http://api", "https://example.com", false)).rejects.toThrow(
      "This page took too long to load."
    );
  });

  it("does not retry a blocked site either, and flags it for the guidance panel", async () => {
    const calls = mockFetch([{ status: 422, body: { error: "the site refused us", blocked: true } }]);
    await expect(scanUrl("http://api", "https://example.com", false)).rejects.toMatchObject({
      blocked: true,
    });
    expect(calls()).toBe(1);
  });

  it("returns the report when the scan succeeds", async () => {
    mockFetch([{ status: 200, body: { url: "https://example.com", score: 80 } }]);
    await expect(scanUrl("http://api", "https://example.com", false)).resolves.toMatchObject({
      score: 80,
    });
  });
});

// Without a deadline, a backend that accepts the connection and never answers
// leaves the spinner turning with nothing the visitor can do but reload and
// lose their place. It happens for the half-minute or so around every deploy.
describe("a request that never comes back", () => {
  it("aborts the request once the deadline passes", async () => {
    vi.useFakeTimers();
    let aborted = false;
    globalThis.fetch = ((_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          aborted = true;
          reject(new DOMException("aborted", "AbortError"));
        });
      })) as typeof fetch;

    const scan = scanUrl("http://api", "https://example.com", false);
    const assertion = expect(scan).rejects.toThrow(/stopped answering/i);
    // Past the three-minute deadline without waiting three real minutes.
    await vi.advanceTimersByTimeAsync(181_000);
    await assertion;
    expect(aborted).toBe(true);
    vi.useRealTimers();
  });

  it("treats a deadline as final, not as something to retry", async () => {
    let calls = 0;
    globalThis.fetch = (() => {
      calls++;
      return Promise.reject(new DOMException("aborted", "AbortError"));
    }) as typeof fetch;

    await expect(scanUrl("http://api", "https://example.com", false)).rejects.toThrow(
      /stopped answering/i
    );
    // One attempt. Retrying spends another full deadline to say the same thing.
    expect(calls).toBe(1);
  });
});

/** Answers every request the same way and keeps what was asked. */
function recordFetch(status: number, body: unknown) {
  const asked: Array<{ url: string; body: Record<string, unknown> | undefined }> = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    asked.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return asked;
}

// The form took sign-in details for a whole site and the request left them
// out, so the audit ran signed out and nobody was told.
describe("a site audit behind a login", () => {
  const auth = { kind: "form" as const, loginUrl: "https://example.com/login", username: "tester", password: "test-only" };

  it("sends the sign-in details with the request", async () => {
    const asked = recordFetch(200, { entryUrl: "https://example.com/" });
    await auditSite("http://api", "https://example.com", 5, auth);
    expect(asked[0].url).toBe("http://api/api/audit");
    expect(asked[0].body).toMatchObject({ url: "https://example.com", maxPages: 5, auth });
  });

  it("sends no auth field when nothing was typed", async () => {
    const asked = recordFetch(200, { entryUrl: "https://example.com/" });
    await auditSite("http://api", "https://example.com", 5);
    expect(asked[0].body).not.toHaveProperty("auth");
  });

  it("shows a failed sign-in as its own sentence, in the reader's language, and not as a blocked site", async () => {
    recordFetch(401, { error: "Signing in didn't work. Check the details and try again." });
    await expect(auditSite("http://api", "https://example.com", 5, auth)).rejects.toMatchObject({
      message: expect.stringMatching(/^Signing in didn.t work\. Check the details and try again\.$/),
      blocked: false,
    });
    // The one failure only an audit can have: the session has to carry over.
    setLang("de");
    try {
      recordFetch(401, { error: "Signing in worked, but the site kept no session the scanner could carry to the other pages." });
      await expect(auditSite("http://api", "https://example.com", 5, auth)).rejects.toThrow(/^Die Anmeldung hat geklappt/);
    } finally {
      setLang("en");
    }
  });
});

describe("the account's history and schedules", () => {
  it("asks for the scans of one page, not of its site", async () => {
    const asked = recordFetch(200, { scans: [] });
    await fetchServerHistory("http://api", "https://example.com/pricing?plan=2");
    expect(asked[0].url).toBe("http://api/api/scans?url=https%3A%2F%2Fexample.com%2Fpricing%3Fplan%3D2&limit=20");
  });

  it("changes a schedule with only what it was given", async () => {
    const asked = recordFetch(200, { schedule: { id: "s1" } });
    await updateSchedule("http://api", "s1", { everyHours: 168, notifyEmail: null });
    expect(asked[0]).toEqual({ url: "http://api/api/schedules/s1", body: { everyHours: 168, notifyEmail: null } });
  });
});
