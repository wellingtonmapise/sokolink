import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test, type TestContext } from "node:test";
import request from "supertest";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/db/database.js";
import type { BuyerRequest, Catalog, CreateListingInput, FarmerListing } from "../src/domain/types.js";
import { createSyntheticDemoService } from "../src/services/synthetic-demo.js";
import { createSqliteService } from "../src/services/sqlite.js";
import type { SharedServices } from "../src/services/types.js";
import { callback, deferred, readListings, temporaryDatabase, webhookHarness, withTimeout } from "./helpers/integration.js";

const listingInput: CreateListingInput = { cropId: "maize", countyId: "kisumu", quantityKg: 50, sourceChannel: "ussd" };

function fileServices(t: TestContext) {
  const fixture = temporaryDatabase(t);
  const database = fixture.open();
  return { ...fixture, database, services: createSqliteService(database), rows: () => readListings(database) };
}

function assertListing(listing: FarmerListing, input: CreateListingInput, before: number): void {
  assert.equal(typeof listing.id, "string");
  assert.ok(listing.id.length > 0);
  assert.equal(new Date(listing.createdAt).toISOString(), listing.createdAt);
  assert.ok(Date.parse(listing.createdAt) >= before && Date.parse(listing.createdAt) <= Date.now());
  assert.deepEqual(listing, { ...input, id: listing.id, createdAt: listing.createdAt });
}

function assertBuyerReply(reply: string, expectedIds = ["buyer-demo-001"]): void {
  assert.match(reply, /SYNTHETIC DEMO/);
  assert.deepEqual(reply.match(/buyer-demo-\d+/g) ?? [], expectedIds);
  assert.match(reply, expectedIds.length ? /not a real buyer/i : /No matching buyer requests/);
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
  test(`default application services give REST and both channels identical results for ${quantityKg} kg`, { timeout: 5000 }, async (t) => {
    const { application, sendWhatsApp } = webhookHarness(t);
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
    const { application, sendWhatsApp } = webhookHarness(t, services);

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

for (const { quantityKg, expectedIds } of [
  { quantityKg: 50, expectedIds: ["buyer-demo-001"] },
  { quantityKg: 25, expectedIds: ["buyer-demo-001"] },
  { quantityKg: 10, expectedIds: [] },
]) {
  test(`complete REST, USSD and WhatsApp journeys persist ${quantityKg} kg in one file database`, async (t) => {
    const fixture = fileServices(t);
    const { application, sendWhatsApp } = webhookHarness(t, fixture.services);
    const input = { ...listingInput, quantityKg };
    assert.deepEqual(fixture.rows(), []);
    const catalog = await request(application).get("/api/v1/catalog").expect(200);
    assert.deepEqual(catalog.body, {
      crops: [{ id: "maize", label: "Dry maize" }],
      counties: [{ id: "kisumu", label: "Kisumu County" }], dataMode: "demo",
    });

    let before = Date.now();
    const rest = await request(application).post("/api/v1/listings").send(input).expect(201);
    assert.deepEqual(rest.body, { listing: rest.body.listing, dataMode: "demo" });
    assertListing(rest.body.listing, input, before);
    const saved = [rest.body.listing as FarmerListing];
    assert.deepEqual(fixture.rows(), saved);
    const search = await request(application).get("/api/v1/buyer-requests")
      .query({ cropId: "maize", countyId: "kisumu", quantityKg: String(quantityKg) }).expect(200);
    const buyer: BuyerRequest = {
      id: "buyer-demo-001", cropId: "maize", countyId: "kisumu", minQuantityKg: 25,
      displayName: "Synthetic demo buyer", status: "active", sourceType: "synthetic_demo",
    };
    assert.deepEqual(search.body, { requests: expectedIds.length ? [buyer] : [], dataMode: "demo" });
    assert.deepEqual(fixture.rows(), saved);

    for (const [text, prompt] of [["", /Dry maize/], ["1", /Kisumu County/], ["1*1", /Quantity in kg/]] as const) {
      const response = await callback(application, text);
      assert.match(response.text, /^CON /);
      assert.match(response.text, prompt);
      assert.deepEqual(fixture.rows(), saved);
    }
    before = Date.now();
    const ussd = await callback(application, `1*1*${quantityKg}`);
    assert.match(ussd.text, /^END /);
    assertBuyerReply(ussd.text, expectedIds);
    assert.equal(fixture.rows().length, 2);
    const ussdListing = fixture.rows()[1];
    assertListing(ussdListing, input, before);
    saved.push(ussdListing);
    assert.deepEqual(fixture.rows(), saved);
    assert.equal((await callback(application, `1*1*${quantityKg}`)).text, ussd.text);
    assert.deepEqual(fixture.rows(), saved);

    for (const [id, text, prompt] of [
      ["greeting", "hi", /Dry maize/], ["crop", "1", /Kisumu County/], ["county", "1", /Quantity in kg/],
    ] as const) {
      assert.match(await sendWhatsApp(id, text), prompt);
      assert.deepEqual(fixture.rows(), saved);
    }
    before = Date.now();
    const whatsapp = await sendWhatsApp("quantity", String(quantityKg));
    assertBuyerReply(whatsapp, expectedIds);
    assert.equal(fixture.rows().length, 3);
    const whatsappListing = fixture.rows()[2];
    assertListing(whatsappListing, { ...input, sourceChannel: "whatsapp" }, before);
    saved.push(whatsappListing);
    assert.equal(await sendWhatsApp("quantity", String(quantityKg)), whatsapp);
    assert.deepEqual(fixture.rows(), saved);
    assert.equal(new Set(saved.map((listing) => listing.id)).size, 3);
  });
}

test("invalid HTTP and channel input leaves the file database unchanged until correction", async (t) => {
  const fixture = fileServices(t);
  const { application, sendWhatsApp } = webhookHarness(t, fixture.services);
  for (const invalid of [
    {}, { ...listingInput, quantityKg: 0 }, { ...listingInput, quantityKg: "50" },
    { ...listingInput, cropId: "beans" }, { ...listingInput, countyId: "nairobi" },
    { ...listingInput, sourceChannel: "rest" }, { ...listingInput, id: "client-id" },
    { ...listingInput, createdAt: "client-time" },
  ]) {
    const response = await request(application).post("/api/v1/listings").send(invalid).expect(400);
    assert.equal(response.body.error.code, "VALIDATION_ERROR");
    assert.ok(response.body.error.details.length > 0);
    assert.deepEqual(fixture.rows(), []);
  }
  for (const text of ["2", "1*2", "1*1*0", "1*1*1.5", "1*1*10001"]) {
    assert.match((await callback(application, text, `invalid-${text}`)).text, /^END Invalid input/);
    assert.deepEqual(fixture.rows(), []);
  }
  await sendWhatsApp("hi", "hi");
  assert.match(await sendWhatsApp("invalid-crop", "2"), /Invalid selection/);
  await sendWhatsApp("crop", "1");
  assert.match(await sendWhatsApp("invalid-county", "2"), /Invalid selection/);
  await sendWhatsApp("county", "1");
  for (const value of ["0", "1.5", "10001", "50kg"]) {
    assert.match(await sendWhatsApp(`invalid-${value}`, value), /Invalid quantity/);
    assert.deepEqual(fixture.rows(), []);
  }
  assertBuyerReply(await sendWhatsApp("valid", "50"));
  assert.equal(fixture.rows().length, 1);
  assert.equal(fixture.rows()[0].sourceChannel, "whatsapp");
});

test("repeated REST POSTs remain non-idempotent and return distinct persisted IDs", async (t) => {
  const fixture = fileServices(t);
  const { application } = webhookHarness(t, fixture.services);
  const first = await request(application).post("/api/v1/listings").send(listingInput).expect(201);
  const second = await request(application).post("/api/v1/listings").send(listingInput).expect(201);
  assert.notEqual(first.body.listing.id, second.body.listing.id);
  assert.deepEqual(fixture.rows(), [first.body.listing, second.body.listing]);
});

test("WhatsApp acknowledgment precedes processing and queued replies have bounded waits", async (t) => {
  const fixture = fileServices(t);
  const gate = deferred<void>();
  const harness = webhookHarness(t, {
    ...fixture.services,
    async getCatalog() { await gate.promise; return fixture.services.getCatalog(); },
  });
  try {
    await harness.postWhatsApp("greeting", "hi");
    assert.deepEqual(harness.sent, []);
    assert.deepEqual(fixture.rows(), []);
    gate.resolve();
    assert.match(await harness.nextReply(), /Dry maize/);
    await harness.postWhatsApp("crop", "1");
    assert.match(await harness.nextReply(), /Kisumu County/);
    await assert.rejects(harness.nextReply("no-message", 20), /Timed out waiting for WhatsApp reply/);
  } finally { gate.resolve(); }
});

test("concurrent duplicate USSD callbacks commit one listing and perform one search", async (t) => {
  const fixture = fileServices(t);
  const gate = deferred<void>();
  const entered = deferred<void>();
  const admitted = deferred<void>();
  let creates = 0; let searches = 0; let requests = 0;
  const { application } = webhookHarness(t, {
    ...fixture.services,
    async createListing(input) { creates++; return fixture.services.createListing(input); },
    async findBuyerRequests(input) {
      searches++; entered.resolve(); await gate.promise;
      return fixture.services.findBuyerRequests(input);
    },
  });
  const server = createServer(application);
  server.on("request", () => { if (++requests === 2) admitted.resolve(); });
  await new Promise<void>((resolve) => { server.listen(0, "127.0.0.1", resolve); });
  const first = callback(server, "1*1*50").then((response) => response);
  const second = callback(server, "1*1*50").then((response) => response);
  try {
    await withTimeout(Promise.all([entered.promise, admitted.promise]), "both USSD callbacks");
    assert.equal(fixture.rows().length, 1);
    const saved = fixture.rows();
    assert.deepEqual({ creates, searches }, { creates: 1, searches: 1 });
    gate.resolve();
    const responses = await Promise.all([first, second]);
    assert.equal(responses[0].text, responses[1].text);
    assertBuyerReply(responses[0].text);
    assert.deepEqual(fixture.rows(), saved);
    assert.deepEqual({ creates, searches }, { creates: 1, searches: 1 });
  } finally {
    gate.resolve();
    await Promise.allSettled([first, second]);
    await new Promise<void>((resolve, reject) => {
      server.close((error) => { if (error) reject(error); else resolve(); });
    });
  }
});

test("concurrent duplicate signed WhatsApp messages commit one listing and perform one search", async (t) => {
  const fixture = fileServices(t);
  const gate = deferred<void>();
  let creates = 0; let searches = 0;
  const harness = webhookHarness(t, {
    ...fixture.services,
    async createListing(input) { creates++; return fixture.services.createListing(input); },
    async findBuyerRequests(input) { searches++; await gate.promise; return fixture.services.findBuyerRequests(input); },
  });
  await harness.sendWhatsApp("hi", "hi"); await harness.sendWhatsApp("crop", "1"); await harness.sendWhatsApp("county", "1");
  try {
    await Promise.all([harness.postWhatsApp("quantity", "50"), harness.postWhatsApp("quantity", "50")]);
    assert.equal(fixture.rows().length, 1);
    const saved = fixture.rows();
    assert.deepEqual({ creates, searches }, { creates: 1, searches: 1 });
    gate.resolve();
    const replies = await Promise.all([harness.nextReply(), harness.nextReply()]);
    assert.equal(replies[0], replies[1]);
    assertBuyerReply(replies[0]);
    assert.deepEqual(fixture.rows(), saved);
    assert.deepEqual({ creates, searches }, { creates: 1, searches: 1 });
  } finally { gate.resolve(); }
});

for (const channel of ["ussd", "whatsapp"] as const) {
  test(`${channel} retries a search failure after commit without creating another listing`, async (t) => {
    const fixture = fileServices(t);
    let creates = 0; let searches = 0;
    const { application, sendWhatsApp } = webhookHarness(t, {
      ...fixture.services,
      async createListing(input) { creates++; return fixture.services.createListing(input); },
      async findBuyerRequests(input) {
        if (++searches === 1) throw new Error("Synthetic search failure");
        return fixture.services.findBuyerRequests(input);
      },
    });
    if (channel === "whatsapp") {
      await sendWhatsApp("hi", "hi"); await sendWhatsApp("crop", "1"); await sendWhatsApp("county", "1");
    }
    const failed = channel === "ussd"
      ? (await callback(application, "1*1*50")).text : await sendWhatsApp("quantity", "50");
    assert.match(failed, /Something went wrong/);
    assert.equal(fixture.rows().length, 1);
    const saved = fixture.rows();
    assert.deepEqual({ creates, searches }, { creates: 1, searches: 1 });
    if (channel === "whatsapp") {
      assert.equal(await sendWhatsApp("quantity", "50"), failed);
      assert.equal(searches, 1);
    }
    const recovered = channel === "ussd"
      ? (await callback(application, "1*1*50")).text : await sendWhatsApp("retry", "retry");
    assertBuyerReply(recovered);
    const repeated = channel === "ussd"
      ? (await callback(application, "1*1*50")).text : await sendWhatsApp("retry", "retry");
    assert.equal(repeated, recovered);
    assert.deepEqual(fixture.rows(), saved);
    assert.deepEqual({ creates, searches }, { creates: 1, searches: 2 });
  });
}

test("real SQLite write failures create no rows and channel retries recover once", async (t) => {
  const fixture = fileServices(t);
  const { application, sendWhatsApp } = webhookHarness(t, fixture.services);
  fixture.database.pragma("query_only = ON");
  const rest = await request(application).post("/api/v1/listings").send(listingInput).expect(500);
  assert.deepEqual(rest.body, { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } });
  assert.match((await callback(application, "1*1*50")).text, /Something went wrong/);
  await sendWhatsApp("hi", "hi"); await sendWhatsApp("crop", "1"); await sendWhatsApp("county", "1");
  assert.match(await sendWhatsApp("quantity", "50"), /Something went wrong/);
  assert.deepEqual(fixture.rows(), []);
  fixture.database.pragma("query_only = OFF");
  assertBuyerReply((await callback(application, "1*1*50")).text);
  assert.equal(fixture.rows().length, 1);
  const first = fixture.rows();
  await callback(application, "1*1*50");
  assert.deepEqual(fixture.rows(), first);
  assertBuyerReply(await sendWhatsApp("retry", "retry"));
  const saved = fixture.rows();
  assert.equal(saved.length, 2);
  await sendWhatsApp("retry", "retry");
  assert.deepEqual(fixture.rows(), saved);
});

for (const reset of ["reset", "start"]) {
  test(`interrupted journeys, ${reset}, and independent users preserve file-database boundaries`, async (t) => {
    const fixture = fileServices(t);
    const { application, sendWhatsApp } = webhookHarness(t, fixture.services);
    await Promise.all([callback(application, "", "farmer-a"), callback(application, "", "farmer-b")]);
    await callback(application, "1", "farmer-a");
    await callback(application, "1*1", "farmer-b");
    assert.deepEqual(fixture.rows(), []);
    assertBuyerReply((await callback(application, "1*1*10", "farmer-b")).text, []);
    const first = fixture.rows();
    assert.equal(first.length, 1);
    assert.equal(first[0].quantityKg, 10);
    assertBuyerReply((await callback(application, "1*1*50", "farmer-a")).text);
    assert.equal(fixture.rows().length, 2);

    const a = "synthetic-farmer-a"; const b = "synthetic-farmer-b";
    await Promise.all([sendWhatsApp("a-hi", "hi", a), sendWhatsApp("b-hi", "hi", b)]);
    await Promise.all([sendWhatsApp("a-crop", "1", a), sendWhatsApp("b-crop", "1", b)]);
    await Promise.all([sendWhatsApp("a-county", "1", a), sendWhatsApp("b-county", "1", b)]);
    const saved = fixture.rows();
    assert.match(await sendWhatsApp("a-reset", reset, a), /Choose crop/);
    assert.deepEqual(fixture.rows(), saved);
    assertBuyerReply(await sendWhatsApp("b-quantity", "10", b), []);
    assert.equal(fixture.rows().length, 3);
    assert.equal(fixture.rows()[2].quantityKg, 10);
    assert.equal(fixture.rows()[2].sourceChannel, "whatsapp");
    assert.match(await sendWhatsApp("a-restart-crop", "1", a), /Choose county/);
    assert.match(await sendWhatsApp("a-restart-county", "1", a), /Quantity/);
    assert.equal(fixture.rows().length, 3);
    assertBuyerReply(await sendWhatsApp("a-quantity", "50", a));
    assert.equal(fixture.rows().length, 4);
    assert.equal(fixture.rows()[3].quantityKg, 50);
    assert.equal(fixture.rows()[3].sourceChannel, "whatsapp");
    assert.equal(new Set(fixture.rows().map((listing) => listing.id)).size, 4);
    await Promise.all([
      sendWhatsApp("a-quantity", "50", a), sendWhatsApp("b-quantity", "10", b),
      callback(application, "1*1*50", "farmer-a"), callback(application, "1*1*10", "farmer-b"),
    ]);
    assert.equal(fixture.rows().length, 4);
  });
}

test("WhatsApp inactivity expiry restarts an unfinished HTTP conversation without a SQLite write", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 10, 17) });
  const fixture = fileServices(t);
  const { sendWhatsApp } = webhookHarness(t, fixture.services);
  await sendWhatsApp("hi", "hi"); await sendWhatsApp("crop", "1");
  t.mock.timers.tick(15 * 60 * 1000 - 1);
  assert.match(await sendWhatsApp("county", "1"), /Quantity/);
  assert.deepEqual(fixture.rows(), []);
  t.mock.timers.tick(15 * 60 * 1000);
  assert.match(await sendWhatsApp("expired-quantity", "50"), /session expired.*Choose crop/);
  assert.deepEqual(fixture.rows(), []);
  await sendWhatsApp("new-crop", "1"); await sendWhatsApp("new-county", "1");
  const before = Date.now();
  assertBuyerReply(await sendWhatsApp("new-quantity", "50"));
  assert.equal(fixture.rows().length, 1);
  assertListing(fixture.rows()[0], { ...listingInput, sourceChannel: "whatsapp" }, before);
});

test("USSD cached replies keep their fixed expiry with real persisted listings", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 10, 17) });
  const fixture = fileServices(t);
  const { application } = webhookHarness(t, fixture.services);
  assertBuyerReply((await callback(application, "1*1*50")).text);
  const saved = fixture.rows();
  t.mock.timers.tick(15 * 60 * 1000 - 1);
  await callback(application, "1*1*50");
  assert.deepEqual(fixture.rows(), saved);
  t.mock.timers.tick(1);
  assertBuyerReply((await callback(application, "1*1*50")).text);
  assert.equal(fixture.rows().length, 2);
  assert.notEqual(fixture.rows()[1].id, saved[0].id);
  assert.deepEqual(fixture.rows()[0], saved[0]);
});

test("application reconstruction preserves all channel listings but starts conversations and caches fresh", async (t) => {
  const fixture = fileServices(t);
  const first = webhookHarness(t, fixture.services);
  const rest = await request(first.application).post("/api/v1/listings").send(listingInput).expect(201);
  assertBuyerReply((await callback(first.application, "1*1*25", "completed-ussd")).text);
  await first.sendWhatsApp("hi", "hi"); await first.sendWhatsApp("crop", "1"); await first.sendWhatsApp("county", "1");
  assertBuyerReply(await first.sendWhatsApp("quantity", "10"), []);
  await first.sendWhatsApp("partial-hi", "hi", "partial-farmer");
  await first.sendWhatsApp("partial-crop", "1", "partial-farmer");
  await callback(first.application, "1*1", "partial-ussd");
  const saved = fixture.rows();
  assert.equal(saved.length, 3);
  assert.deepEqual(saved[0], rest.body.listing);
  assert.deepEqual(saved.map((row) => [row.sourceChannel, row.quantityKg]), [["ussd", 50], ["ussd", 25], ["whatsapp", 10]]);
  fixture.database.close();

  const database = fixture.open();
  const second = webhookHarness(t, createSqliteService(database));
  assert.deepEqual(readListings(database), saved);
  assert.match(await second.sendWhatsApp("resume", "1", "partial-farmer"), /Choose crop/);
  assert.match(await second.sendWhatsApp("quantity", "10"), /Choose crop/);
  assert.match((await callback(second.application, "", "completed-ussd")).text, /^CON .*Crop:/s);
  assert.match((await callback(second.application, "", "partial-ussd")).text, /^CON .*Crop:/s);
  assert.deepEqual(readListings(database), saved);
  const search = await request(second.application).get("/api/v1/buyer-requests")
    .query({ cropId: "maize", countyId: "kisumu", quantityKg: "50" }).expect(200);
  assert.deepEqual(search.body.requests.map((buyer: BuyerRequest) => buyer.id), ["buyer-demo-001"]);
  assert.deepEqual(readListings(database), saved);
});
