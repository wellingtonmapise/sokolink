import type { Catalog, CountyId, CropId } from "./types.js";

const catalog: Catalog = {
  crops: [{ id: "maize", label: "Dry maize" }],
  counties: [{ id: "kisumu", label: "Kisumu County" }],
};

export async function getCatalog(): Promise<Catalog> {
  return {
    crops: catalog.crops.map((crop) => ({ ...crop })),
    counties: catalog.counties.map((county) => ({ ...county })),
  };
}

export function isCropId(value: unknown): value is CropId {
  return typeof value === "string" && catalog.crops.some((crop) => crop.id === value);
}

export function isCountyId(value: unknown): value is CountyId {
  return typeof value === "string" && catalog.counties.some((county) => county.id === value);
}
