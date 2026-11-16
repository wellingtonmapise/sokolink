// Local engineering demo only: no provider connection or real buyer data.
import { createApp } from "../src/app.js";
import type { UssdServices } from "../src/channels/ussd/flow.js";

const services: UssdServices = {
  async getCatalog() {
    return { crops: [{ id: "maize", label: "Dry maize" }], counties: [{ id: "kisumu", label: "Kisumu County" }] };
  },
  async createListing() { return { id: "synthetic-listing" }; },
  async findBuyerRequests(input) {
    return input.quantityKg >= 25 ? [{ id: "buyer-demo-001", cropId: "maize", countyId: "kisumu", minQuantityKg: 25, displayName: "Synthetic demo buyer", status: "active", sourceType: "synthetic_demo" }] : [];
  }
};
const app = createApp({ ussdServices: services });
app.listen(3001, "127.0.0.1", () => {
  console.log("Synthetic USSD demo listening on http://127.0.0.1:3001/webhooks/ussd");
});
