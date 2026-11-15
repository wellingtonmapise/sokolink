import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { app } from "../src/app.js";

test("GET /health returns 200 and the health status as JSON", async () => {
  const response = await request(app)
    .get("/health")
    .expect("Content-Type", /json/)
    .expect(200);

  assert.deepEqual(response.body, { status: "ok" });
});
