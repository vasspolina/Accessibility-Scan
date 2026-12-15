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
  it("serves demo.html with the spark bundle", async () => {
    const res = await app.inject({ method: "GET", url: "/demo.html" });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('src="./widget-business-spark.js"');
  });

  it("sends the old spark address on to demo.html", async () => {
    const res = await app.inject({ method: "GET", url: "/demo-spark.html" });
    expect(res.statusCode).toBe(301);
    expect(res.headers.location).toBe("/demo.html");
  });
});
