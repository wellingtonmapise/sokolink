import { test } from "node:test";
import assert from "node:assert/strict";
import { createSyntheticDemoService } from "../src/services/synthetic-demo.js";
import { UssdFlow } from "../src/channels/ussd/flow.js";
import { WhatsAppFlow } from "../src/channels/whatsapp/flow.js";
import type { BuyerRequest, CreateListingInput } from "../src/domain/types.js";
import { ValidationError } from "../src/domain/validation.js";
import type { SharedServices } from "../src/services/types.js";

test("shared synthetic service validates and matches both channels consistently", async () => {
  const shared: SharedServices = createSyntheticDemoService();
  const ussd = new UssdFlow(shared);
  const whatsapp = new WhatsAppFlow(shared);
  const ussdReply = await ussd.handle("synthetic-session", "1*1*50");
  await whatsapp.handle("synthetic-sender", "1", "hi");
  await whatsapp.handle("synthetic-sender", "2", "1");
  await whatsapp.handle("synthetic-sender", "3", "1");
  const whatsappReply = await whatsapp.handle("synthetic-sender", "4", "50");
  for (const reply of [ussdReply, whatsappReply]) { assert.match(reply, /buyer-demo-001/); assert.match(reply, /SYNTHETIC DEMO/); }
  assert.equal((await shared.findBuyerRequests({ cropId: "maize", countyId: "kisumu", quantityKg: 25 })).length, 1);
  assert.equal((await shared.findBuyerRequests({ cropId: "maize", countyId: "kisumu", quantityKg: 10 })).length, 0);
  await assert.rejects(shared.findBuyerRequests({ cropId: "maize", countyId: "kisumu", quantityKg: 0 }), { code: "VALIDATION_ERROR" });
});

test("buyer search sorts matching mixed-case IDs in ASCII order", async () => {
  const ids = ["buyer-demo-a", "buyer-demo-Z", "buyer-demo-B", "buyer-demo-10", "buyer-demo-2", "buyer-demo-A"];
  const fixture: BuyerRequest = {
    id: "synthetic-sort-fixture",
    cropId: "maize",
    countyId: "kisumu",
    minQuantityKg: 25,
    displayName: "SYNTHETIC sorting fixture (not a real buyer)",
    status: "active",
    sourceType: "synthetic_demo",
  };
  const buyers: BuyerRequest[] = [
    ...ids.map(id => ({ ...fixture, id })),
    { ...fixture, id: "buyer-demo-0-inactive", status: "inactive" },
    { ...fixture, id: "buyer-demo-0-too-large", minQuantityKg: 100 },
  ];
  const shared = createSyntheticDemoService(buyers);
  const results = await shared.findBuyerRequests({ cropId: "maize", countyId: "kisumu", quantityKg: 50 });

  assert.deepEqual(results.map(buyer => buyer.id), [
    "buyer-demo-10", "buyer-demo-2", "buyer-demo-A", "buyer-demo-B", "buyer-demo-Z", "buyer-demo-a",
  ]);
  assert.deepEqual(buyers.slice(0, ids.length).map(buyer => buyer.id), ids);
});

test("shared listing creation preserves canonical fields and generates unique IDs and timestamps", async () => {
  const shared: SharedServices = createSyntheticDemoService();
  const input: CreateListingInput = { cropId: "maize", countyId: "kisumu", quantityKg: 50, sourceChannel: "ussd" };
  const first = await shared.createListing(input);
  const second = await shared.createListing({ ...input, sourceChannel: "whatsapp" });

  assert.deepEqual(first, { ...input, id: first.id, createdAt: first.createdAt });
  assert.equal(second.sourceChannel, "whatsapp");
  assert.ok(first.id.length > 0);
  assert.notEqual(first.id, second.id);
  for (const listing of [first, second]) {
    assert.equal(new Date(listing.createdAt).toISOString(), listing.createdAt);
  }
});

test("shared listing and search reject invalid quantities with the same validation details", async () => {
  const shared: SharedServices = createSyntheticDemoService();
  const input: CreateListingInput = { cropId: "maize", countyId: "kisumu", quantityKg: 0, sourceChannel: "ussd" };
  const expected = (error: unknown) => {
    assert.ok(error instanceof ValidationError);
    assert.equal(error.code, "VALIDATION_ERROR");
    assert.deepEqual(error.details, [{ field: "quantityKg", message: "Must be an integer from 1 to 10000 kg." }]);
    return true;
  };

  await assert.rejects(shared.createListing(input), expected);
  await assert.rejects(shared.findBuyerRequests({ cropId: input.cropId, countyId: input.countyId, quantityKg: input.quantityKg }), expected);

  const clientFields = { ...input, quantityKg: 50, id: "client-id", createdAt: "2026-01-01T00:00:00.000Z" };
  await assert.rejects(shared.createListing(clientFields), (error: unknown) => {
    assert.ok(error instanceof ValidationError);
    assert.deepEqual(error.details, [
      { field: "id", message: "Unknown field." },
      { field: "createdAt", message: "Unknown field." },
    ]);
    return true;
  });
});
