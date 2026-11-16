import { createHmac, timingSafeEqual } from "node:crypto";
import express, { Router } from "express";
import type { WhatsAppFlow } from "./flow.js";
import type { WhatsAppSender } from "./client.js";

export function whatsappRouter(config: { verifyToken?: string; appSecret?: string; flow: WhatsAppFlow; sender: WhatsAppSender }): Router {
  const router = Router();
  router.get("/webhooks/whatsapp", (req, res) => {
    if (!config.verifyToken) { res.sendStatus(503); return; }
    if (req.query["hub.mode"] === "subscribe" && req.query["hub.verify_token"] === config.verifyToken && typeof req.query["hub.challenge"] === "string") res.status(200).send(req.query["hub.challenge"]);
    else res.sendStatus(403);
  });
  router.post("/webhooks/whatsapp", express.raw({ type: "application/json", limit: "1mb" }), (req, res) => {
    if (!config.appSecret) { res.sendStatus(503); return; }
    const signature = req.get("X-Hub-Signature-256") ?? "";
    if (!Buffer.isBuffer(req.body) || !/^sha256=[a-f0-9]{64}$/i.test(signature)) { res.sendStatus(403); return; }
    const expected = createHmac("sha256", config.appSecret).update(req.body).digest();
    const actual = Buffer.from(signature.slice(7), "hex");
    if (!timingSafeEqual(expected, actual)) { res.sendStatus(403); return; }
    let payload: unknown;
    try { payload = JSON.parse(req.body.toString("utf8")); } catch { res.sendStatus(400); return; }
    // Acknowledge immediately; processing and outbound delivery happen asynchronously.
    res.sendStatus(200);
    void dispatch(payload, config.flow, config.sender);
  });
  return router;
}
async function dispatch(payload: unknown, flow: WhatsAppFlow, sender: WhatsAppSender): Promise<void> {
  const data = payload as { object?: string; entry?: { changes?: { value?: { messages?: { id?: unknown; from?: unknown; type?: unknown; text?: { body?: unknown } }[] } }[] }[] } | null;
  if (data?.object !== "whatsapp_business_account" || !Array.isArray(data.entry)) return;
  for (const entry of data.entry) {
    if (!Array.isArray(entry?.changes)) continue;
    for (const change of entry.changes) {
      if (!Array.isArray(change?.value?.messages)) continue;
      for (const message of change.value.messages) {
        if (typeof message?.id !== "string" || typeof message.from !== "string" || message.type !== "text" || typeof message.text?.body !== "string") continue;
        try { await sender.sendText(message.from, await flow.handle(message.from, message.id, message.text.body)); }
        catch { /* No credentials, payloads, or phone numbers in logs. */ }
      }
    }
  }
}
