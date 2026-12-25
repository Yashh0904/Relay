import { describe, test, expect } from "vitest";
import request from "supertest";
import { app } from "../app.js";

describe("GET /api/health", () => {
  test("runs 200 and OK status", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("OK");
    expect(res.body.uptime).toBeTypeOf("number");

    expect(res.body.timestamp).toBeTypeOf("string");
  })
});