import express, { Router } from "express";
import type { UssdFlow } from "./flow.js";

export function ussdRouter(flow: UssdFlow): Router {
  const router = Router();
  router.post("/webhooks/ussd", express.urlencoded({ extended: false, limit: "16kb" }), async (req, res) => {
    const { sessionId, serviceCode, phoneNumber, text } = req.body ?? {};
    if (typeof sessionId !== "string" || !sessionId || typeof serviceCode !== "string" || !serviceCode || typeof phoneNumber !== "string" || !phoneNumber || typeof text !== "string") {
      res.type("text/plain").send("END Invalid request. Please redial to start again.");
      return;
    }
    res.type("text/plain").send(await flow.handle(sessionId, text));
  });
  return router;
}
