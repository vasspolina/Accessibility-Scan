import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";

let app: FastifyInstance;

beforeAll(async () => {
  const { buildApp } = await import("../src/app.js");
  app = await buildApp();
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe("the scanner page", () => {
  it("serves the redesign at demo.html, with its files", async () => {
    const page = await app.inject({ method: "GET", url: "/demo.html" });
    expect(page.statusCode).toBe(200);
    for (const file of ["styles.css", "app.js"]) {
      expect(page.body).toContain(`"scanner-redesign-2026-12-23/${file}"`);
      const res = await app.inject({ method: "GET", url: `/scanner-redesign-2026-12-23/${file}` });
      expect(res.statusCode).toBe(200);
    }
  });

  it("keeps demo.html and the redesign's own page the same markup", async () => {
    const demo = await app.inject({ method: "GET", url: "/demo.html" });
    const own = await app.inject({ method: "GET", url: "/scanner-redesign-2026-12-23/" });
    const body = (html: string) =>
      html.slice(html.indexOf("<body")).replaceAll("scanner-redesign-2026-12-23/", "");
    expect(body(demo.body)).toBe(body(own.body));
  });

  it("serves the widget scanner at demo-classic.html with the spark bundle", async () => {
    const res = await app.inject({ method: "GET", url: "/demo-classic.html" });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('src="./widget-business-spark.js"');
  });

  it("sends the old spark address on to demo.html", async () => {
    const res = await app.inject({ method: "GET", url: "/demo-spark.html" });
    expect(res.statusCode).toBe(301);
    expect(res.headers.location).toBe("/demo.html");
  });
});
