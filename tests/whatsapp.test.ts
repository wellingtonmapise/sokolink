import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import request from "supertest";
import { WhatsAppFlow } from "../src/channels/whatsapp/flow.js";
import type { SharedServices } from "../src/services/types.js";
import { CloudApiClient } from "../src/channels/whatsapp/client.js";
import { createApp } from "../src/app.js";

function fixture() {
  let listings = 0; let searches = 0; let failSearch = false;
  const services: SharedServices = {
    getCatalog: async () => ({ crops: [{ id: "maize", label: "Dry maize" }], counties: [{ id: "kisumu", label: "Kisumu County" }] }),
    createListing: async input => { listings++; return { ...input, id: "listing", createdAt: "2026-01-01T00:00:00Z" }; },
    findBuyerRequests: async input => { searches++; if (failSearch) throw new Error("offline"); return input.quantityKg < 25 ? [] : [{ id: "buyer-demo-001", cropId: "maize", countyId: "kisumu", minQuantityKg: 25, displayName: "SYNTHETIC Buyer A", status: "active", sourceType: "synthetic_demo" }]; }
  };
  return { services, counts: () => ({ listings, searches }), fail: (v: boolean) => { failSearch = v; } };
}
async function inputs(flow: WhatsAppFlow, quantity = "50") {
  await flow.handle("sender", "1", "hi"); await flow.handle("sender", "2", "1"); await flow.handle("sender", "3", "1"); return flow.handle("sender", "4", quantity);
}
test("conversation validates inputs, uses shared services and deduplicates concurrent deliveries", async () => {
  const f = fixture(); const flow = new WhatsAppFlow(f.services);
  assert.match(await flow.handle("sender", "1", "hi"), /Choose crop/);
  assert.match(await flow.handle("sender", "x", "2"), /Invalid selection/);
  assert.match(await flow.handle("sender", "2", "1"), /Choose county/);
  assert.match(await flow.handle("sender", "3", "1"), /Quantity/);
  for (const value of ["0", "1.5", "10001", "50kg", "-1"]) assert.match(await flow.handle("sender", `bad${value}`, value), /Invalid quantity/);
  const [a, b] = await Promise.all([flow.handle("sender", "4", "50"), flow.handle("sender", "4", "50")]);
  assert.equal(a, b); assert.match(a, /SYNTHETIC DEMO — not a real buyer.*buyer-demo-001/);
  assert.equal(await flow.handle("sender", "4", "50"), a);
  assert.deepEqual(f.counts(), { listings: 1, searches: 1 });
  assert.match(await flow.handle("sender", "5", "hi"), /Choose crop/);
  assert.match(await flow.handle("sender", "6", "reset"), /Choose crop/);
});
test("zero results and expired sessions", async () => {
  let now = 0; const f = fixture(); const flow = new WhatsAppFlow(f.services, () => now);
  assert.match(await inputs(flow, "10"), /No matching buyer/);
  await flow.handle("other", "a", "hi"); now += 900000;
  assert.match(await flow.handle("other", "b", "1"), /expired.*Choose crop/);
});
test("search failure retries without creating another listing", async () => {
  const f = fixture(); f.fail(true); const flow = new WhatsAppFlow(f.services);
  const failed = await inputs(flow); assert.match(failed, /try again/i);
  assert.equal(await flow.handle("sender", "4", "50"), failed);
  f.fail(false); assert.match(await flow.handle("sender", "5", "retry"), /buyer-demo-001/);
  assert.deepEqual(f.counts(), { listings: 1, searches: 2 });
});
test("webhook verifies challenge and raw signature, acknowledges and sends text", async () => {
  const f = fixture(); const sent: string[] = [];
  const app = createApp({ services: f.services, verifyToken: "verify", appSecret: "secret", sender: { sendText: async (_to, body) => { sent.push(body); } } });
  await request(app).get("/webhooks/whatsapp").query({ "hub.mode": "subscribe", "hub.verify_token": "verify", "hub.challenge": "123" }).expect(200, "123");
  await request(app).get("/webhooks/whatsapp").query({ "hub.mode": "subscribe", "hub.verify_token": "wrong", "hub.challenge": "123" }).expect(403);
  const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ value: { messages: [{ id: "m1", from: "test", type: "text", text: { body: "hi" } }] } }] }] });
  const signature = `sha256=${createHmac("sha256", "secret").update(body).digest("hex")}`;
  await request(app).post("/webhooks/whatsapp").set("Content-Type", "application/json").send(body).expect(403);
  await request(app).post("/webhooks/whatsapp").set("Content-Type", "application/json").set("X-Hub-Signature-256", signature).send(body + " ").expect(403);
  await request(app).post("/webhooks/whatsapp").set("Content-Type", "application/json").set("X-Hub-Signature-256", signature).send(body).expect(200);
  await new Promise(resolve => setTimeout(resolve, 20)); assert.match(sent[0]!, /Choose crop/);
});
test("Cloud API client sends text and rejects provider errors", async () => {
  let captured: { url: string; init?: RequestInit } | undefined;
  const mock: typeof fetch = async (url, init) => { captured = { url: String(url), init }; return new Response(null, { status: 200 }); };
  await new CloudApiClient({ apiVersion: "v1.0", phoneNumberId: "123", accessToken: "token" }, mock).sendText("recipient", "hello");
  assert.equal(captured!.url, "https://graph.facebook.com/v1.0/123/messages");
  assert.equal((captured!.init!.headers as Record<string, string>).Authorization, "Bearer token");
  assert.equal(JSON.parse(String(captured!.init!.body)).text.body, "hello");
  await assert.rejects(new CloudApiClient({ apiVersion: "v1.0", phoneNumberId: "123", accessToken: "token" }, async () => new Response(null, { status: 500 })).sendText("recipient", "hello"));
});
