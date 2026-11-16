export type CropId = "maize";
export type CountyId = "kisumu";
export type SourceChannel = "ussd" | "whatsapp";
export type DataMode = "demo";

export interface Crop {
  id: CropId;
  label: string;
}

export interface County {
  id: CountyId;
  label: string;
}

export interface Catalog {
  crops: Crop[];
  counties: County[];
}

export interface CreateListingInput {
  cropId: CropId;
  countyId: CountyId;
  quantityKg: number;
  sourceChannel: SourceChannel;
}

export interface FarmerListing extends CreateListingInput {
  id: string;
  createdAt: string;
}

export interface BuyerRequest {
  id: string;
  cropId: CropId;
  countyId: CountyId;
  minQuantityKg: number;
  displayName: string;
  status: "active" | "inactive";
  sourceType: "synthetic_demo";
}

export interface MarketPrice {
  id: string;
  cropId: CropId;
  countyId: CountyId;
  marketName: string;
  pricePerKgKes: number;
  priceType: "wholesale" | "retail";
  currency: "KES";
  unit: "kg";
  sourceType: "synthetic_demo";
  observedAt: null;
  sourceUrl: null;
}

export interface BuyerSearchInput {
  cropId: CropId;
  countyId: CountyId;
  quantityKg: number;
}

export interface MarketPriceQuery {
  cropId: CropId;
  countyId: CountyId;
}

export interface ValidationIssue {
  field: string;
  message: string;
}
