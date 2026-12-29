import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadSampleBriefs, loadVenues } from "../src/data";
import { createApp } from "../src/server";

process.env.NODE_ENV = "test";
const server = createApp(loadVenues(), loadSampleBriefs());
let base = "";

beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const post = (body: unknown, type = "application/json") =>
  fetch(`${base}/api/match`, { method: "POST", headers: { "content-type": type }, body: typeof body === "string" ? body : JSON.stringify(body) });

describe("HTTP API", () => {
  it("GET /healthz reports ok and venue count", async () => {
    const res = await fetch(`${base}/healthz`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "ok", venuesLoaded: 25 });
  });

  it("POST /api/match with a full brief", async () => {
    const res = await post({ guests: 40, day: "saturday", budget: 3000, mustHaves: ["private-room"], style: "seated dinner" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results.length).toBeGreaterThan(0);
    expect(body.results[0]).toHaveProperty("reason");
  });

  it("POST /api/match with a sample brief id", async () => {
    const body = await (await post({ briefId: "b4" })).json();
    expect(body.briefId).toBe("b4");
  });

  it("returns 400 for an invalid brief", async () => {
    const res = await post({ guests: "lots", day: "friday" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/guests/);
  });

  it("returns 400 for malformed JSON and 415 for the wrong content type", async () => {
    expect((await post("{not json")).status).toBe(400);
    expect((await post("guests=40", "text/plain")).status).toBe(415);
  });

  it("returns 405 for the wrong method and 404 for unknown paths", async () => {
    expect((await fetch(`${base}/api/match`)).status).toBe(405);
    expect((await fetch(`${base}/nope`)).status).toBe(404);
  });
});
