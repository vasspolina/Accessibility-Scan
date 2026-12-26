import { afterAll, beforeAll, beforeEach, describe, it, expect, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import type { AccessibilityReport } from "../src/types/report.js";

/**
 * POST /api/audit with include and exclude patterns, with the browser taken
 * out. What is tested is what the caller is told: an audit of one page has to
 * say that the patterns left the others out, or it reads as a site of one page.
 */

const mocks = vi.hoisted(() => ({
  links: [] as Array<{ href: string; text: string }>,
  scanned: [] as string[],
}));

vi.mock("../src/services/render/renderPage.js", async (original) => ({
  ...(await original<object>()),
  renderAndScan: async (url: string) => ({ domSignals: { pageLinks: mocks.links }, finalUrl: url }),
}));

vi.mock("../src/services/scanPipeline.js", async (original) => ({
  ...(await original<object>()),
  scanUrlToReport: async (url: string): Promise<AccessibilityReport> => {
    mocks.scanned.push(new URL(url).pathname);
    return {
      url,
      scannedAt: "2026-12-25T10:00:00.000Z",
      score: 90,
      summary: { critical: 0, serious: 0, moderate: 0, minor: 0, total: 0 },
      categorySummary: { accessibility: 0, designClarity: 0, darkPattern: 0 },
      findings: [],
      meta: { axeVersion: "1", renderTimeMs: 1, aiReviewTimeMs: 0, aiReviewStatus: "disabled_by_request" },
    } as AccessibilityReport;
  },
}));

const { buildApp } = await import("../src/app.js");

// An address by number, so the guard asks no name server.
const SITE = "http://203.0.113.10";
let app: FastifyInstance;

beforeAll(async () => {
  // The site has no robots.txt and no sitemap.
  vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
  app = await buildApp();
});
afterAll(async () => {
  await app.close();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  mocks.scanned = [];
  mocks.links = ["/shop/chair", "/shop/table", "/blog/news", "/contact"].map((href) => ({ href, text: href }));
});

let caller = 0;
const audit = (body: object) =>
  app.inject({
    method: "POST",
    url: "/api/audit",
    // The route is rate limited by address; each case is its own caller.
    remoteAddress: `198.51.100.${++caller}`,
    payload: { url: `${SITE}/`, maxPages: 10, ...body },
  });

describe("POST /api/audit with patterns", () => {
  it("scans the entry page and the pages the patterns let through, and counts both sides", async () => {
    const res = await audit({ include: ["/shop/**"], exclude: ["/shop/table"] });
    expect(res.statusCode).toBe(200);
    expect(mocks.scanned.sort()).toEqual(["/", "/shop/chair"]);
    expect(res.json().patterns).toEqual({ include: ["/shop/**"], exclude: ["/shop/table"], matched: 1, leftOut: 3 });
  });

  it("scans only the entry page when the patterns match nothing, and says why", async () => {
    const res = await audit({ include: ["/products/**"] });
    expect(res.statusCode).toBe(200);
    expect(mocks.scanned).toEqual(["/"]);
    expect(res.json().patterns.message).toBe(
      "The patterns match none of the 4 other pages found on this site, so only the address you gave was scanned."
    );
  });

  it("does not blame the patterns when the site showed no other page", async () => {
    mocks.links = [];
    const res = await audit({ exclude: ["/blog/**"] });
    expect(res.json().patterns).toMatchObject({ matched: 0, leftOut: 0, message: expect.stringContaining("No other page was found") });
  });

  it("scans the entry page even when it is excluded", async () => {
    await audit({ exclude: ["/**"] });
    expect(mocks.scanned).toEqual(["/"]);
  });

  it("leaves an audit without patterns as it was", async () => {
    const res = await audit({});
    expect(mocks.scanned).toHaveLength(5);
    expect(res.json().patterns).toBeUndefined();
  });

  it("refuses a pattern it cannot use by name, before it opens the site", async () => {
    const res = await audit({ exclude: ["blog"], auth: { kind: "cookies", cookies: [{ name: "sid", value: "s3cr3t" }] } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('"blog" must be a path that starts with /');
    expect(res.body).not.toContain("s3cr3t");
    expect(mocks.scanned).toEqual([]);
  });
});
