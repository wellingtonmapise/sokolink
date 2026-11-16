import express from "express";
import { UssdFlow, type UssdServices } from "./channels/ussd/flow.js";
import { ussdRouter } from "./channels/ussd/webhook.js";
import { healthRouter } from "./routes/health.js";
import { whatsappRouter } from "./channels/whatsapp/webhook.js";
import { WhatsAppFlow, type WhatsAppServices } from "./channels/whatsapp/flow.js";
import { CloudApiClient, type WhatsAppSender } from "./channels/whatsapp/client.js";

const unavailable = async (): Promise<never> => { throw new Error("Shared backend not configured"); };
export function createApp(options: { services?: WhatsAppServices; ussdServices?: UssdServices; sender?: WhatsAppSender; verifyToken?: string; appSecret?: string } = {}) {
  const app = express();
  const services = options.services ?? { getCatalog: unavailable, createListing: unavailable, findBuyerRequests: unavailable };
  const sender = options.sender ?? new CloudApiClient({ accessToken: process.env.META_ACCESS_TOKEN ?? "", phoneNumberId: process.env.META_PHONE_NUMBER_ID ?? "", apiVersion: process.env.META_API_VERSION ?? "" });
  app.use(healthRouter);
  app.use(ussdRouter(new UssdFlow(options.ussdServices ?? { getCatalog: unavailable, createListing: unavailable, findBuyerRequests: unavailable })));
  app.use(whatsappRouter({ verifyToken: options.verifyToken ?? process.env.META_VERIFY_TOKEN, appSecret: options.appSecret ?? process.env.META_APP_SECRET, flow: new WhatsAppFlow(services), sender }));
  return app;
}
export const app = createApp();
