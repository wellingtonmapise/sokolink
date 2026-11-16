import assert from "node:assert/strict";
import { test } from "node:test";
import { getCatalog } from "../src/domain/catalog.js";
import { validateMarketPriceQuery } from "../src/domain/validation.js";

const expectedCatalog = {
  crops: [{ id: "maize", label: "Dry maize" }],
  counties: [{ id: "kisumu", label: "Kisumu County" }],
};

test("getCatalog returns the approved identifiers and display labels", async () => {
  assert.deepEqual(await getCatalog(), expectedCatalog);
});

test("callers cannot change the shared catalog through returned objects", async () => {
  const result = await getCatalog();
  result.crops[0].label = "Changed label";
  result.counties[0].label = "Changed county";
  result.crops.length = 0;
  result.counties.length = 0;

  assert.deepEqual(await getCatalog(), expectedCatalog);
  assert.deepEqual(validateMarketPriceQuery({ cropId: "maize", countyId: "kisumu" }), {
    cropId: "maize",
    countyId: "kisumu",
  });
});
