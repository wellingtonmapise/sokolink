import type {
  BuyerRequest,
  BuyerSearchInput,
  Catalog,
  CreateListingInput,
  FarmerListing,
} from "../domain/types.js";

export interface SharedServices {
  getCatalog(): Promise<Catalog>;
  createListing(input: CreateListingInput): Promise<FarmerListing>;
  findBuyerRequests(input: BuyerSearchInput): Promise<BuyerRequest[]>;
}
