import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { UssdFlow } from "../src/channels/ussd/flow.js";
import type { SharedServices } from "../src/services/types.js";

function fixture() {
  let listings = 0;
  let failSearch = false;
  const services: SharedServices = {
    async getCatalog() { return { crops: [{ id: "maize", label: "Dry maize" }], counties: [{ id: "kisumu", label: "Kisumu County" }] }; },
    async createListing(input) { assert.equal(input.sourceChannel, "ussd"); listings++; return { ...input, id: "listing-demo", createdAt: "2026-11-16T00:00:00.000Z" }; },
    async findBuyerRequests(input) { if (failSearch) { failSearch = false; throw Error("unavailable"); } return input.quantityKg >= 25 ? [{ id: "buyer-demo-001", cropId: "maize", countyId: "kisumu", minQuantityKg: 25, displayName: "Demo", status: "active", sourceType: "synthetic_demo" }] : []; }
  };
  return { services, count: () => listings, failNext: () => { failSearch = true; } };
}
function callback(app: ReturnType<typeof createApp>, text: string, sessionId = "session") {
  return request(app).post("/webhooks/ussd").type("form").send({ sessionId, serviceCode: "*123#", phoneNumber: "+254700000000", text });
}
test("USSD cumulative menus, validation and synthetic matches", async () => {
  const f = fixture(); const app = createApp({ services: f.services });
  for (const [input, expected] of [["", "CON SokoLink SYNTHETIC DEMO\nCrop:\n1. Dry maize"], ["1", "CON County:\n1. Kisumu County"], ["1*1", "CON Quantity in kg (whole number, 1-10000)?"], ["1*1*50", "END SYNTHETIC DEMO: buyer-demo-001, min 25 kg. Not a real buyer."]]) {
    const res = await callback(app, input); assert.equal(res.status, 200); assert.match(res.headers["content-type"], /^text\/plain/); assert.equal(res.text, expected);
  }
  assert.equal(f.count(), 1);
  for (const value of ["2", "1*2", "1*1*0", "1*1*10001", "1*1*1.5", "1*1*5*1"]) assert.match((await callback(app, value, value)).text, /^END Invalid input/);
  assert.equal((await callback(app, "1*1*10", "zero")).text, "END SYNTHETIC DEMO: No matching buyer requests for this quantity.");
});
test("retries retain listing after search failure and deduplicate concurrent callbacks", async () => {
  const f = fixture(); const app = createApp({ services: f.services }); f.failNext();
  assert.match((await callback(app, "1*1*50")).text, /^END Something went wrong/);
  const replies = await Promise.all([callback(app, "1*1*50"), callback(app, "1*1*50")]);
  assert.equal(replies[0].text, replies[1].text); assert.match(replies[0].text, /buyer-demo-001/); assert.equal(f.count(), 1);
  assert.match((await callback(app, "1*1*60")).text, /^END Invalid input/);
});

test("cached USSD retries do not extend the fixed 15-minute retention window", async () => {
  let now = 0;
  const f = fixture();
  const flow = new UssdFlow(f.services, () => now);
  const first = await flow.handle("fixed-expiry", "1*1*50");
  assert.match(first, /buyer-demo-001/);
  assert.equal(f.count(), 1);

  for (const time of [14 * 60 * 1000, 15 * 60 * 1000 - 1]) {
    now = time;
    assert.equal(await flow.handle("fixed-expiry", "1*1*50"), first);
    assert.equal(f.count(), 1);
  }

  now = 15 * 60 * 1000;
  assert.equal(await flow.handle("fixed-expiry", "1*1*50"), first);
  assert.equal(f.count(), 2);
});
test("malformed callbacks and shared backend failures fail safely", async () => {
  const app = createApp({ services: { ...fixture().services, async getCatalog() { throw new Error("Backend failure"); } } });
  assert.match((await request(app).post("/webhooks/ussd").type("form").send({ text: "" })).text, /^END Invalid request/);
  assert.match((await callback(app, "")).text, /^END Something went wrong/);
});
