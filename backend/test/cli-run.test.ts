import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { run, type RunDeps } from "../src/cli.js";
import { AuthError, type AuthConfig } from "../src/services/auth/authenticate.js";
import type { AccessibilityFinding, AccessibilityReport } from "../src/types/report.js";

/**
 * The command from its arguments to its exit code, with the browser and the
 * network taken out. The order things happen in is what is tested: a list of
 * right functions called in the wrong order filed tickets for findings the
 * owner had marked ignored.
 */

function finding(ruleId: string, fingerprint: string, overrides: Partial<AccessibilityFinding> = {}): AccessibilityFinding {
  return {
    id: fingerprint,
    source: "automated",
    severity: "serious",
    category: "accessibility",
    selector: `.${ruleId}`,
    description: `Fault ${ruleId}.`,
    suggestedFix: "Fix it.",
    ruleId,
    wcagCriterion: "1.1.1",
    wcagLevel: "A",
    fingerprint,
    ...overrides,
  };
}

function report(url: string, findings: AccessibilityFinding[]): AccessibilityReport {
  return {
    url,
    scannedAt: "2026-12-25T10:00:00.000Z",
    score: 80,
    summary: { critical: 0, serious: findings.length, moderate: 0, minor: 0, total: findings.length },
    categorySummary: { accessibility: findings.length, designClarity: 0, darkPattern: 0 },
    findings,
    meta: { axeVersion: "1", renderTimeMs: 1, aiReviewTimeMs: 0, aiReviewStatus: "disabled_by_request" },
  };
}

const FOUND = [
  finding("open-rule", "aaaaaaaaaaaaaaaa"),
  finding("ignored-rule", "bbbbbbbbbbbbbbbb"),
  finding("false-rule", "cccccccccccccccc"),
  finding("fixed-rule", "dddddddddddddddd"),
];
const TRIAGE = [
  { fingerprint: "bbbbbbbbbbbbbbbb", state: "ignored" },
  { fingerprint: "cccccccccccccccc", state: "false-positive" },
  { fingerprint: "dddddddddddddddd", state: "fixed" },
];

type Call = { url: string; method: string; body: string };
let calls: Call[];
let printed: string;
let dir: string;
let answer: (url: string, method: string) => Response;
const scanned: Array<{ url: string; auth?: AuthConfig; pictures?: boolean }> = [];

function deps(overrides: Partial<RunDeps> = {}): RunDeps {
  return {
    scan: async (url, _ai, auth, pictures) => {
      scanned.push({ url, auth, pictures });
      return report(url, FOUND);
    },
    openSession: async (signIn) => signIn.auth,
    assertSignedIn: async () => {},
    ...overrides,
  };
}

const ENV = ["A11Y_SERVER", "A11Y_API_KEY", "A11Y_COOKIES", "A11Y_USERNAME", "A11Y_PASSWORD", "GITHUB_TOKEN"];

beforeEach(() => {
  for (const name of ENV) vi.stubEnv(name, undefined);
  dir = mkdtempSync(path.join(tmpdir(), "a11y-run-"));
  calls = [];
  scanned.length = 0;
  printed = "";
  const keep = (...args: unknown[]) => void (printed += `${args.join(" ")}\n`);
  vi.spyOn(console, "log").mockImplementation(keep);
  vi.spyOn(console, "error").mockImplementation(keep);
  answer = (url, method) => {
    if (url.includes("/api/findings/state")) return Response.json({ states: TRIAGE });
    if (url.endsWith("/api/scans")) return Response.json({ savedAs: "scan-1" });
    if (url.includes("api.github.com") && method === "GET") return Response.json([]);
    if (url.includes("api.github.com")) return Response.json({ html_url: "https://github.com/o/r/issues/1" }, { status: 201 });
    return new Response("", { status: 404 });
  };
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const call = { url: String(input), method: init?.method ?? "GET", body: String(init?.body ?? "") };
    calls.push(call);
    return answer(call.url, call.method);
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

const file = (name: string) => path.join(dir, name);
const read = (name: string) => readFileSync(file(name), "utf8");
const SERVER = ["--server", "https://scanner.test", "--api-key", "ascan_k"];

describe("the site's triage and the tickets", () => {
  it("writes and files no ticket for a finding the owner set aside, and one for a fault marked fixed and still there", async () => {
    vi.stubEnv("GITHUB_TOKEN", "ghp_t");
    const code = await run(["https://shop.test/", ...SERVER, "--tickets", file("t.md"), "--github-issues", "o/r"], deps());
    expect(code).toBe(0);
    const filed = calls.filter((c) => c.url.includes("api.github.com") && c.method === "POST").map((c) => c.body).join("\n");
    for (const tickets of [read("t.md"), filed]) {
      expect(tickets).toContain("open-rule");
      expect(tickets).toContain("fixed-rule");
      expect(tickets).not.toContain("ignored-rule");
      expect(tickets).not.toContain("false-rule");
    }
    expect(printed).toContain("2 findings set aside by the site's triage (ignored or false positive), not counted against thresholds and given no ticket");
    expect(printed).toContain("1 finding marked fixed is still found, and counted");
  });

  it("asks for the triage once for a site, before anything is filed, and judges the thresholds by the same answer", async () => {
    vi.stubEnv("GITHUB_TOKEN", "ghp_t");
    const code = await run(["https://shop.test/", "https://shop.test/a", ...SERVER, "--github-issues", "o/r", "--fail-on", "serious"], deps());
    expect(code).toBe(1);
    // Two pages, each with the open fault and the one that was not fixed.
    expect(printed).toContain("found 4 serious");
    const asked = calls.filter((c) => c.url.includes("/api/findings/state"));
    expect(asked).toHaveLength(1);
    expect(calls.indexOf(asked[0])).toBeLessThan(calls.findIndex((c) => c.url.includes("api.github.com")));
  });

  it("keeps the triage out of the files it writes and the report it saves", async () => {
    await run(["https://shop.test/", ...SERVER, "--json", file("r.json"), "--sarif", file("r.sarif"), "--csv", file("r.csv")], deps());
    const saved = calls.find((c) => c.url.endsWith("/api/scans"))?.body ?? "";
    for (const written of [read("r.json"), saved]) {
      expect(written).toContain("ignored-rule");
      expect(written).not.toContain("triage");
      expect(written).not.toContain("false-positive");
    }
    expect(read("r.sarif")).toContain("ignored-rule");
    expect(read("r.csv")).toContain("ignored-rule");
  });

  it("files nothing for a site whose triage it could not read, and says so", async () => {
    vi.stubEnv("GITHUB_TOKEN", "ghp_t");
    const usual = answer;
    answer = (url, method) => (url.includes("/api/findings/state") ? Response.json({ error: "busy" }, { status: 503 }) : usual(url, method));
    const code = await run(["https://shop.test/", ...SERVER, "--tickets", file("t.md"), "--github-issues", "o/r", "--fail-on", "serious"], deps());
    expect(calls.filter((c) => c.url.includes("api.github.com") && c.method === "POST")).toEqual([]);
    expect(printed).toContain("WARNING: no GitHub issues filed for https://shop.test");
    // The file and the thresholds take every finding, as they did.
    expect(read("t.md")).toContain("ignored-rule");
    expect(printed).toContain("so every finding counts");
    expect(code).toBe(1);
  });

  it("files as before when there is no server to ask", async () => {
    vi.stubEnv("GITHUB_TOKEN", "ghp_t");
    await run(["https://shop.test/", "--github-issues", "o/r"], deps());
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(4);
  });
});

describe("a signed-in run", () => {
  it("signs in once for all its pages and scans each with the session", async () => {
    vi.stubEnv("A11Y_USERNAME", "tester@shop.test");
    vi.stubEnv("A11Y_PASSWORD", "hunter2-secret");
    const session: AuthConfig = { kind: "session", state: { cookies: [], origins: [] }, loginPath: "/login" };
    let signIns = 0;
    const looked: Array<[string, string | undefined]> = [];
    const code = await run(
      ["https://shop.test/orders", "https://shop.test/account", "--login-url", "https://shop.test/login", "--json", file("r.json")],
      deps({
        openSession: async () => {
          signIns += 1;
          return session;
        },
        assertSignedIn: async (url, _session, loginUrl) => void looked.push([url, loginUrl]),
      })
    );
    expect(code).toBe(0);
    expect(signIns).toBe(1);
    expect(looked.map(([url]) => url).sort()).toEqual(["https://shop.test/account", "https://shop.test/orders"]);
    expect(looked[0][1]).toBe("https://shop.test/login");
    expect(scanned.every((s) => s.auth === session && s.pictures === false)).toBe(true);
    expect(printed).toContain("scanning signed in (account from A11Y_USERNAME)");
    expect(printed + read("r.json")).not.toContain("hunter2");
  });

  it("exits 2 when the sign-in fails, scans nothing and prints no secret", async () => {
    vi.stubEnv("A11Y_USERNAME", "tester@shop.test");
    vi.stubEnv("A11Y_PASSWORD", "hunter2-secret");
    const code = await run(
      ["https://shop.test/orders", "--login-url", "https://shop.test/login", "--json", file("r.json")],
      deps({
        openSession: async () => {
          throw new Error('page.fill: "hunter2-secret" for tester@shop.test');
        },
      })
    );
    expect(code).toBe(2);
    expect(scanned).toEqual([]);
    expect(printed).toContain("Scan failed: could not sign in.");
    expect(printed).not.toContain("hunter2");
    expect(printed).not.toContain("tester@shop.test");
    expect(() => read("r.json")).toThrow();
  });

  it("exits 2 when the page turns out to be the sign-in form, and does not scan it", async () => {
    vi.stubEnv("A11Y_COOKIES", "sid=expired-session");
    const bounced = deps({
      assertSignedIn: async (url) => {
        if (url.endsWith("/orders")) throw new AuthError("The page sent the scanner to a sign-in form, so it was not scanned.");
      },
    });
    expect(await run(["https://shop.test/orders"], bounced)).toBe(2);
    expect(scanned).toEqual([]);
    expect(printed).toContain("Scan failed: The page sent the scanner to a sign-in form");
    // One page of two: the other is scanned, and the run is still not a pass.
    expect(await run(["https://shop.test/orders", "https://shop.test/help"], bounced)).toBe(2);
    expect(printed).toContain("INCOMPLETE");
  });

  it("does not send one host's session to another", async () => {
    vi.stubEnv("A11Y_COOKIES", "sid=abcd");
    expect(await run(["https://shop.test/", "https://other.test/"], deps())).toBe(2);
    expect(printed).toContain("shop.test, other.test");
    expect(scanned).toEqual([]);
  });

  it("scans a PDF without asking whether it is signed in, since it is not opened as a page", async () => {
    vi.stubEnv("A11Y_COOKIES", "sid=abcd");
    const asked: string[] = [];
    await run(["https://shop.test/terms.PDF"], deps({ assertSignedIn: async (url) => void asked.push(url) }));
    expect(asked).toEqual([]);
    expect(scanned).toHaveLength(1);
  });

  it("scans with no session and with pictures when no sign-in was given", async () => {
    await run(["https://shop.test/"], deps({ openSession: async () => { throw new Error("not asked for"); } }));
    expect(scanned).toEqual([{ url: "https://shop.test/", auth: undefined, pictures: true }]);
    expect(printed).not.toContain("signed in");
  });
});

describe("the pages of a sitemap", () => {
  const sitemap = (...paths: string[]) => {
    const usual = answer;
    answer = (url, method) =>
      url.endsWith("/sitemap.xml") ? new Response(paths.map((p) => `https://shop.test${p}`).join("\n")) : usual(url, method);
  };
  const MAP = ["--sitemap", "https://shop.test/sitemap.xml"];
  const urls = () => scanned.map((s) => new URL(s.url).pathname);

  it("takes the pages the patterns let through, and says how many that was", async () => {
    sitemap("/", "/shop/a", "/shop/b", "/shop/b/print", "/blog/x");
    expect(await run([...MAP, "--include", "/shop/**", "--exclude", "/**/print", "--max-pages", "1"], deps())).toBe(0);
    expect(urls()).toEqual(["/shop/a"]);
    expect(printed).toContain("sitemap lists 5 pages; 2 match the patterns; scanning 1 (raise --max-pages to scan more)");
  });

  it("does not offer more pages than the patterns leave", async () => {
    sitemap("/", "/shop/a", "/blog/x");
    await run([...MAP, "--include", "/shop/**", "--max-pages", "1"], deps());
    expect(printed).toContain("sitemap lists 3 pages; 1 matches the patterns; scanning 1\n");
  });

  it("exits 2 when the patterns leave none, with a page named beside the sitemap as well", async () => {
    sitemap("/", "/shop/a");
    expect(await run([...MAP, "--include", "/products/**"], deps())).toBe(2);
    expect(await run(["https://shop.test/", ...MAP, "--include", "/products/**"], deps())).toBe(2);
    expect(printed).toContain("None of the 2 pages in https://shop.test/sitemap.xml matches the --include and --exclude patterns, so nothing was scanned.");
    expect(scanned).toEqual([]);
  });

  it("always scans an address a person named", async () => {
    sitemap("/shop/a");
    await run(["https://shop.test/blog/x", ...MAP, "--exclude", "/blog/**"], deps());
    expect(urls().sort()).toEqual(["/blog/x", "/shop/a"]);
  });

  it("signed in, opens no sitemap address that signs out or changes the account", async () => {
    vi.stubEnv("A11Y_COOKIES", "sid=abcd");
    sitemap("/orders", "/logout", "/account/delete");
    expect(await run(MAP, deps())).toBe(0);
    expect(urls()).toEqual(["/orders"]);
    expect(printed).toContain("2 left out");
    sitemap("/logout");
    scanned.length = 0;
    expect(await run(MAP, deps())).toBe(2);
    expect(scanned).toEqual([]);
  });
});
