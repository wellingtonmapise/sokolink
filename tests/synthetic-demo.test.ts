import { test } from "node:test";
import assert from "node:assert/strict";
import { createSyntheticDemoService } from "../src/services/synthetic-demo.js";
import { UssdFlow } from "../src/channels/ussd/flow.js";
import { WhatsAppFlow } from "../src/channels/whatsapp/flow.js";

test("shared synthetic service validates and matches both channels consistently", async () => {
  const shared = createSyntheticDemoService();
  const ussd = new UssdFlow(shared);
  const whatsapp = new WhatsAppFlow({ ...shared, async createListing(input) { return { ...await shared.createListing(input), sourceChannel: "whatsapp" as const }; } });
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
