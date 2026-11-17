import express from "express";
import { UssdFlow } from "./channels/ussd/flow.js";
import { ussdRouter } from "./channels/ussd/webhook.js";
import { healthRouter } from "./routes/health.js";
import { apiRouter } from "./routes/api/index.js";
import { whatsappRouter } from "./channels/whatsapp/webhook.js";
import { WhatsAppFlow } from "./channels/whatsapp/flow.js";
import { CloudApiClient, type WhatsAppSender } from "./channels/whatsapp/client.js";
import { createSyntheticDemoService } from "./services/synthetic-demo.js";
import type { SharedServices } from "./services/types.js";

export function createApp(options: {
  services?: SharedServices;
  sender?: WhatsAppSender;
  verifyToken?: string;
  appSecret?: string;
} = {}) {
  const app = express();
  const services = options.services ?? createSyntheticDemoService();
  const sender = options.sender ?? new CloudApiClient({
    accessToken: process.env.META_ACCESS_TOKEN ?? "",
    phoneNumberId: process.env.META_PHONE_NUMBER_ID ?? "",
    apiVersion: process.env.META_API_VERSION ?? "",
  });
  app.use(healthRouter);
  app.use("/api/v1", apiRouter(services));
  app.use(ussdRouter(new UssdFlow(services)));
  app.use(whatsappRouter({
    verifyToken: options.verifyToken ?? process.env.META_VERIFY_TOKEN,
    appSecret: options.appSecret ?? process.env.META_APP_SECRET,
    flow: new WhatsAppFlow(services),
    sender,
  }));
  return app;
}
export const app = createApp();
