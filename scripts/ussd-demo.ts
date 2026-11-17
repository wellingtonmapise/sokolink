// Local engineering demo only: no provider connection or real buyer data.
import { createApp } from "../src/app.js";
import { createSyntheticDemoService } from "../src/services/synthetic-demo.js";

const shared = createSyntheticDemoService();
const app = createApp({
  ussdServices: shared,
  services: {
    getCatalog: shared.getCatalog,
    findBuyerRequests: shared.findBuyerRequests,
    async createListing(input) { return { ...await shared.createListing(input), sourceChannel: "whatsapp" as const }; }
  }
});
app.listen(3001, "127.0.0.1", () => {
  console.log("Synthetic USSD demo listening on http://127.0.0.1:3001/webhooks/ussd");
});
