import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import request from "supertest";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/db/database.js";
import type { BuyerRequest, Catalog, FarmerListing } from "../src/domain/types.js";
import { createSyntheticDemoService } from "../src/services/synthetic-demo.js";
import { createSqliteService } from "../src/services/sqlite.js";
import type { SharedServices } from "../src/services/types.js";

function callback(application: ReturnType<typeof createApp>, text: string, sessionId = "integration-session") {
  return request(application)
    .post("/webhooks/ussd")
    .type("form")
    .send({ sessionId, serviceCode: "*123#", phoneNumber: "+254700000000", text })
    .expect(200)
    .expect("Content-Type", /^text\/plain/);
}

function webhookHarness(services?: SharedServices) {
  const secret = "integration-test-secret";
  let receiveReply: ((body: string) => void) | undefined;
  const application = createApp({
    services,
    verifyToken: "integration-test-token",
    appSecret: secret,
    sender: { async sendText(_to, body) { receiveReply?.(body); } },
  });

  async function sendWhatsApp(id: string, text: string): Promise<string> {
    const reply = new Promise<string>((resolve) => { receiveReply = resolve; });
    const body = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [{ changes: [{ value: { messages: [{
        id,
        from: "synthetic-integration-sender",
        type: "text",
        text: { body: text },
      }] } }] }],
    });
    const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
    await request(application)
      .post("/webhooks/whatsapp")
      .set("Content-Type", "application/json")
      .set("X-Hub-Signature-256", signature)
      .send(body)
      .expect(200);
    return reply;
  }

  return { application, sendWhatsApp };
}

test("the application factory supports a synthetic USSD backend", async () => {
  const response = await callback(createApp(), "1*1*50", "factory-default");
  assert.match(response.text, /SYNTHETIC DEMO.*buyer-demo-001/);
  assert.match(response.text, /Not a real buyer/);
});

for (const { quantityKg, expectedIds } of [
  { quantityKg: 50, expectedIds: ["buyer-demo-001"] },
  { quantityKg: 25, expectedIds: ["buyer-demo-001"] },
  { quantityKg: 10, expectedIds: [] },
]) {
  test(`default application services give REST and both channels identical results for ${quantityKg} kg`, { timeout: 5000 }, async () => {
    const { application, sendWhatsApp } = webhookHarness();
    const ussdCrop = await callback(application, "");
    assert.match(ussdCrop.text, /Dry maize/);
    assert.match(await sendWhatsApp("greeting", "hi"), /Dry maize/);

    const ussdCounty = await callback(application, "1");
    assert.match(ussdCounty.text, /Kisumu County/);
    assert.match(await sendWhatsApp("crop", "1"), /Kisumu County/);
    assert.match(await sendWhatsApp("county", "1"), /Quantity in kg/);

    const ussdResult = await callback(application, `1*1*${quantityKg}`);
    const whatsappResult = await sendWhatsApp("quantity", String(quantityKg));
    const apiResult = await request(application).get("/api/v1/buyer-requests")
      .query({ cropId: "maize", countyId: "kisumu", quantityKg: String(quantityKg) }).expect(200);
    assert.deepEqual(apiResult.body.requests.map((buyer: BuyerRequest) => buyer.id), expectedIds);
    assert.equal(apiResult.body.dataMode, "demo");
    for (const reply of [ussdResult.text, whatsappResult]) {
      assert.match(reply, /SYNTHETIC DEMO/);
      assert.deepEqual(reply.match(/buyer-demo-\d+/g) ?? [], expectedIds);
      assert.match(reply, expectedIds.length ? /not a real buyer/i : /No matching buyer requests/);
    }
  });
}

for (const storage of ["memory", "sqlite"]) {
  test(`one injected ${storage} service handles REST, both channels, invalid input, and retries`, { timeout: 5000 }, async (t) => {
    const database = storage === "sqlite" ? openDatabase(":memory:") : undefined;
    if (database) t.after(() => { database.close(); });
    const backend = database ? createSqliteService(database) : createSyntheticDemoService();
    const catalogs: Catalog[] = [];
    const listings: FarmerListing[] = [];
    const matches: BuyerRequest[][] = [];
    const services: SharedServices = {
      async getCatalog() {
        const catalog = await backend.getCatalog();
        catalogs.push(catalog);
        return catalog;
      },
      async createListing(input) {
        const listing = await backend.createListing(input);
        listings.push(listing);
        return listing;
      },
      async findBuyerRequests(input) {
        const buyers = await backend.findBuyerRequests(input);
        matches.push(buyers);
        return buyers;
      },
    };
    const { application, sendWhatsApp } = webhookHarness(services);

    assert.match((await callback(application, "1*1*0", "invalid")).text, /END Invalid input/);
    await sendWhatsApp("greeting", "hi");
    await sendWhatsApp("crop", "1");
    await sendWhatsApp("county", "1");
    assert.match(await sendWhatsApp("invalid-quantity", "0"), /Invalid quantity/);
    await request(application).post("/api/v1/listings").send({
      cropId: "maize", countyId: "kisumu", quantityKg: 0, sourceChannel: "ussd",
    }).expect(400);
    assert.equal(listings.length, 0);

    const ussdReply = (await callback(application, "1*1*50")).text;
    const whatsappReply = await sendWhatsApp("quantity", "50");
    assert.equal(listings.length, 2);
    assert.deepEqual(listings.map((listing) => listing.sourceChannel), ["ussd", "whatsapp"]);
    assert.notEqual(listings[0].id, listings[1].id);
    assert.deepEqual(matches[0], matches[1]);
    assert.deepEqual(matches[0].map((buyer) => buyer.id), ["buyer-demo-001"]);
    const expectedCatalog = await backend.getCatalog();
    const catalogResponse = await request(application).get("/api/v1/catalog").expect(200);
    assert.deepEqual(catalogResponse.body, { ...expectedCatalog, dataMode: "demo" });
    const listingResponse = await request(application).post("/api/v1/listings").send({
      cropId: "maize", countyId: "kisumu", quantityKg: 50, sourceChannel: "whatsapp",
    }).expect(201);
    assert.deepEqual(listingResponse.body, { listing: listings[2], dataMode: "demo" });
    assert.equal(listings.length, 3);
    assert.equal(new Set(listings.map((listing) => listing.id)).size, 3);
    const searchResponse = await request(application).get("/api/v1/buyer-requests")
      .query({ cropId: "maize", countyId: "kisumu", quantityKg: "50" }).expect(200);
    assert.deepEqual(searchResponse.body, { requests: matches[0], dataMode: "demo" });
    assert.deepEqual(matches[2], matches[0]);
    assert.ok(catalogs.length > 0);
    for (const catalog of catalogs) assert.deepEqual(catalog, expectedCatalog);

    assert.equal((await callback(application, "1*1*50")).text, ussdReply);
    assert.equal(await sendWhatsApp("quantity", "50"), whatsappReply);
    assert.equal(listings.length, 3);
    assert.equal(matches.length, 3);
    if (database) {
      const saved = database.prepare("SELECT * FROM farmer_listings ORDER BY rowid").all();
      assert.deepEqual(saved, listings);
    }
  });
}
