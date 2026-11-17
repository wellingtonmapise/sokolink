import { randomUUID } from "node:crypto";
import { getCatalog } from "../domain/catalog.js";
import type { BuyerRequest, BuyerSearchInput, CreateListingInput, FarmerListing } from "../domain/types.js";
import { validateBuyerSearchInput, validateCreateListingInput } from "../domain/validation.js";
import type { SharedServices } from "./types.js";

// Buyer requests are synthetic demo fixtures. A supplied writer can persist listings.
export function createSyntheticDemoService(
  buyerRequests?: readonly BuyerRequest[],
  saveListing?: (listing: FarmerListing) => void,
): SharedServices {
  const listings: FarmerListing[] = [];
  const writeListing = saveListing ?? ((listing: FarmerListing) => { listings.push(listing); });
  const buyers: BuyerRequest[] = buyerRequests
    ? buyerRequests.map(buyer => ({ ...buyer }))
    : [{ id: "buyer-demo-001", cropId: "maize", countyId: "kisumu", minQuantityKg: 25, displayName: "Synthetic demo buyer", status: "active", sourceType: "synthetic_demo" }];
  return {
    getCatalog,
    async createListing(input: CreateListingInput): Promise<FarmerListing> {
      const listing: FarmerListing = { ...validateCreateListingInput(input), id: randomUUID(), createdAt: new Date().toISOString() };
      writeListing(listing);
      return { ...listing };
    },
    async findBuyerRequests(input: BuyerSearchInput): Promise<BuyerRequest[]> {
      const query = validateBuyerSearchInput(input);
      return buyers
        .filter(b => b.status === "active" && b.cropId === query.cropId && b.countyId === query.countyId && query.quantityKg >= b.minQuantityKg)
        .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
        .map(b => ({ ...b }));
    }
  };
}
