import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp } from "../helpers/server";

let app: Awaited<ReturnType<typeof buildTestApp>>;

beforeAll(async () => {
  app = await buildTestApp();
});

afterAll(async () => {
  await app.close();
});

describe("GET /health", () => {
  it("returns 200 with status, checks.database, and checks.redis", async () => {
    const res = await app.inject({ method: "GET", url: "/health" });

    expect(res.statusCode).toBe(200);

    const body = JSON.parse(res.body);
    expect(body).toHaveProperty("status");
    expect(body).toHaveProperty("checks.database");
    expect(body).toHaveProperty("checks.redis");
    expect(body).toHaveProperty("timestamp");
    expect(["healthy", "degraded"]).toContain(body.status);
    expect(body.checks.database).toBe("ok");
  });
});

describe("GET /internal/health", () => {
  it("returns 401 without X-Internal-Key header", async () => {
    const res = await app.inject({ method: "GET", url: "/internal/health" });

    expect(res.statusCode).toBe(401);

    const body = JSON.parse(res.body);
    expect(body.error).toBe("Unauthorized");
  });

  it("returns 200 with correct X-Internal-Key header and includes latencyMs", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/internal/health",
      headers: { "x-internal-key": "test-internal-key" },
    });

    expect(res.statusCode).toBe(200);

    const body = JSON.parse(res.body);
    expect(body).toHaveProperty("status");
    expect(body).toHaveProperty("checks.database.status");
    expect(body).toHaveProperty("checks.database.latencyMs");
    expect(body).toHaveProperty("checks.redis.status");
    expect(body).toHaveProperty("checks.redis.latencyMs");
    expect(body).toHaveProperty("uptime");
    expect(body).toHaveProperty("timestamp");
    expect(typeof body.checks.database.latencyMs).toBe("number");
    expect(body.checks.database.status).toBe("ok");
  });
});
