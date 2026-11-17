import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { createApp } from "../src/app.js";
import { getCatalog } from "../src/domain/catalog.js";
import type { BuyerRequest } from "../src/domain/types.js";
import { ValidationError } from "../src/domain/validation.js";
import { createSyntheticDemoService } from "../src/services/synthetic-demo.js";
import type { SharedServices } from "../src/services/types.js";

const listingInput = { cropId: "maize", countyId: "kisumu", quantityKg: 50, sourceChannel: "ussd" };
const searchQuery = { cropId: "maize", countyId: "kisumu", quantityKg: "50" };
const app = createApp();

function validationBody(field: string, message: string) {
  return { error: { code: "VALIDATION_ERROR", message: "Request validation failed.", details: [{ field, message }] } };
}

test("GET /api/v1/catalog returns the canonical catalog with the demo envelope", async () => {
  const response = await request(app).get("/api/v1/catalog").expect(200).expect("Content-Type", /json/);
  assert.deepEqual(response.body, {
    crops: [{ id: "maize", label: "Dry maize" }],
    counties: [{ id: "kisumu", label: "Kisumu County" }],
    dataMode: "demo",
  });
});

test("POST /api/v1/listings returns a server-generated listing for either channel", async () => {
  const application = createApp();
  const ids = new Set<string>();
  for (const sourceChannel of ["ussd", "whatsapp"]) {
    const input = { ...listingInput, sourceChannel };
    const before = Date.now();
    const response = await request(application).post("/api/v1/listings").send(input).expect(201).expect("Content-Type", /json/);
    const { id, createdAt } = response.body.listing;
    assert.equal(typeof id, "string");
    assert.ok(id.length > 0);
    assert.ok(!ids.has(id));
    ids.add(id);
    assert.equal(new Date(createdAt).toISOString(), createdAt);
    assert.ok(Date.parse(createdAt) >= before && Date.parse(createdAt) <= Date.now());
    assert.deepEqual(response.body, { listing: { ...input, id, createdAt }, dataMode: "demo" });
  }
});

test("listing HTTP validation rejects invalid quantities and accepts both boundaries", async () => {
  const application = createApp();
  for (const quantityKg of [0, -1, 1.5, 10001, "50", "fifty", null, true, [], {}]) {
    const response = await request(application).post("/api/v1/listings").send({ ...listingInput, quantityKg }).expect(400);
    const message = Array.isArray(quantityKg) || (quantityKg !== null && typeof quantityKg === "object")
      ? "Must be a single value." : "Must be an integer from 1 to 10000 kg.";
    assert.deepEqual(response.body, validationBody("quantityKg", message), JSON.stringify(quantityKg));
  }
  for (const quantityKg of [1, 10000]) {
    const response = await request(application).post("/api/v1/listings").send({ ...listingInput, quantityKg }).expect(201);
    assert.equal(response.body.listing.quantityKg, quantityKg);
  }
});

test("listing HTTP validation rejects missing fields individually and together", async () => {
  const application = createApp();
  for (const field of Object.keys(listingInput)) {
    const input: Record<string, unknown> = { ...listingInput };
    delete input[field];
    const response = await request(application).post("/api/v1/listings").send(input).expect(400);
    assert.deepEqual(response.body, validationBody(field, "Required field."));
  }
  const response = await request(application).post("/api/v1/listings").send({}).expect(400);
  assert.deepEqual(response.body.error.details, Object.keys(listingInput).map((field) => ({ field, message: "Required field." })));
});

test("listing HTTP validation rejects extra fields including client IDs and timestamps", async () => {
  for (const field of ["id", "createdAt", "phoneNumber", "dataMode"]) {
    const response = await request(app).post("/api/v1/listings").send({ ...listingInput, [field]: "client-value" }).expect(400);
    assert.deepEqual(response.body, validationBody(field, "Unknown field."));
  }
});

test("listing HTTP validation rejects unknown IDs, invalid source channels, and non-scalar fields", async () => {
  const cases: [string, unknown, string][] = [
    ["cropId", "beans", "Unknown cropId. Use the catalog."],
    ["cropId", "Maize", "Unknown cropId. Use the catalog."],
    ["cropId", null, "Unknown cropId. Use the catalog."],
    ["cropId", 1, "Unknown cropId. Use the catalog."],
    ["countyId", "nairobi", "Unknown countyId. Use the catalog."],
    ["countyId", "Kisumu County", "Unknown countyId. Use the catalog."],
    ["countyId", null, "Unknown countyId. Use the catalog."],
    ["countyId", false, "Unknown countyId. Use the catalog."],
    ...["web", "USSD", "", null, 1, false].map((value): [string, unknown, string] => ["sourceChannel", value, "Must be ussd or whatsapp."]),
    ["cropId", ["maize"], "Must be a single value."],
    ["countyId", { id: "kisumu" }, "Must be a single value."],
    ["sourceChannel", ["ussd"], "Must be a single value."],
  ];
  for (const [field, value, message] of cases) {
    const response = await request(app).post("/api/v1/listings").send({ ...listingInput, [field]: value }).expect(400);
    assert.deepEqual(response.body, validationBody(field, message), `${field}: ${JSON.stringify(value)}`);
  }
});

test("valid JSON scalars, null, and arrays are listing validation errors", async () => {
  for (const body of ["null", "[]", '"maize"', "50", "true"]) {
    const response = await request(app).post("/api/v1/listings").type("json").send(body).expect(400);
    assert.deepEqual(response.body, validationBody("input", "Must be an object."));
  }
  const response = await request(app).post("/api/v1/listings").expect(400);
  assert.deepEqual(response.body, validationBody("input", "Must be an object."));
});

test("malformed JSON returns the contract INVALID_JSON envelope", async () => {
  const response = await request(app).post("/api/v1/listings").type("json").send('{"cropId":').expect(400).expect("Content-Type", /json/);
  assert.deepEqual(response.body, { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } });
});

test("oversized JSON returns 413 with a safe validation envelope", async () => {
  const body = " ".repeat(110000) + JSON.stringify(listingInput);
  const response = await request(app).post("/api/v1/listings").type("json").send(body).expect(413).expect("Content-Type", /json/);
  assert.deepEqual(response.body, validationBody("body", "Request body is too large."));
});

test("unsupported JSON charset returns 415 with a safe validation envelope", async () => {
  const response = await request(app).post("/api/v1/listings")
    .set("Content-Type", "application/json; charset=iso-8859-1")
    .send(JSON.stringify(listingInput)).expect(415).expect("Content-Type", /json/);
  assert.deepEqual(response.body, validationBody("Content-Type", "Unsupported request charset."));
});

test("unsupported content encoding returns 415 with a safe validation envelope", async () => {
  const response = await request(app).post("/api/v1/listings").type("json")
    .set("Content-Encoding", "unsupported").send(listingInput).expect(415).expect("Content-Type", /json/);
  assert.deepEqual(response.body, validationBody("Content-Encoding", "Unsupported content encoding."));
});

test("buyer searches return the shared synthetic fixture at and above its minimum", async () => {
  const backend = createSyntheticDemoService();
  const application = createApp({ services: backend });
  for (const quantityKg of [25, 50, 10000]) {
    const response = await request(application).get("/api/v1/buyer-requests").query({ ...searchQuery, quantityKg }).expect(200).expect("Content-Type", /json/);
    assert.deepEqual(response.body, {
      requests: [{
        id: "buyer-demo-001",
        cropId: "maize",
        countyId: "kisumu",
        minQuantityKg: 25,
        displayName: "Synthetic demo buyer",
        status: "active",
        sourceType: "synthetic_demo",
      }],
      dataMode: "demo",
    });
  }
});

test("valid buyer searches below the minimum return 200 with an empty array", async () => {
  for (const quantityKg of [1, 10, 24]) {
    const response = await request(app).get("/api/v1/buyer-requests").query({ ...searchQuery, quantityKg }).expect(200);
    assert.deepEqual(response.body, { requests: [], dataMode: "demo" });
  }
});

test("buyer searches preserve active-only, inclusive minimum, and ASCII ID matching", async () => {
  const buyer: BuyerRequest = {
    id: "buyer-A", cropId: "maize", countyId: "kisumu", minQuantityKg: 25,
    displayName: "SYNTHETIC demo buyer (not a real buyer)", status: "active", sourceType: "synthetic_demo",
  };
  const services = createSyntheticDemoService([
    { ...buyer, id: "buyer-a" }, { ...buyer, id: "buyer-inactive", status: "inactive" },
    { ...buyer, id: "buyer-large", minQuantityKg: 51 }, buyer,
  ]);
  const response = await request(createApp({ services })).get("/api/v1/buyer-requests").query(searchQuery).expect(200);
  assert.deepEqual(response.body.requests.map((result: BuyerRequest) => result.id), ["buyer-A", "buyer-a"]);
});

test("buyer searches reject unknown or noncanonical crop and county IDs", async () => {
  for (const [field, value, message] of [
    ["cropId", "beans", "Unknown cropId. Use the catalog."],
    ["cropId", "Maize", "Unknown cropId. Use the catalog."],
    ["countyId", "nairobi", "Unknown countyId. Use the catalog."],
    ["countyId", "Kisumu County", "Unknown countyId. Use the catalog."],
  ]) {
    const response = await request(app).get("/api/v1/buyer-requests").query({ ...searchQuery, [field]: value }).expect(400);
    assert.deepEqual(response.body, validationBody(field, message));
  }
});

test("buyer queries require complete digit-only quantities within the domain boundaries", async () => {
  for (const quantityKg of ["0", "-1", "1.5", "10001", "fifty", "50kg", "+50", "5e1", "0x32", "", " 50", "50 ", "50\n", "50\r", "NaN", "Infinity", "9".repeat(400)]) {
    const response = await request(app).get("/api/v1/buyer-requests").query({ ...searchQuery, quantityKg }).expect(400);
    assert.deepEqual(response.body, validationBody("quantityKg", "Must be an integer from 1 to 10000 kg."), JSON.stringify(quantityKg));
  }
  const response = await request(app).get("/api/v1/buyer-requests").query({ ...searchQuery, quantityKg: "0050" }).expect(200);
  assert.equal(response.body.requests.length, 1);
});

test("buyer query validation rejects missing, extra, and repeated fields", async () => {
  for (const field of Object.keys(searchQuery)) {
    const query: Record<string, unknown> = { ...searchQuery };
    delete query[field];
    const missing = await request(app).get("/api/v1/buyer-requests").query(query).expect(400);
    assert.deepEqual(missing.body, validationBody(field, "Required field."));
    const repeated = await request(app).get("/api/v1/buyer-requests").query({ ...searchQuery, [field]: [searchQuery[field as keyof typeof searchQuery], "50"] }).expect(400);
    assert.deepEqual(repeated.body, validationBody(field, "Must be a single value."));
  }
  const response = await request(app).get("/api/v1/buyer-requests").query({ ...searchQuery, extra: "value" }).expect(400);
  assert.deepEqual(response.body, validationBody("extra", "Unknown field."));
});

test("catalog and listing endpoints reject undocumented query fields", async () => {
  const catalog = await request(app).get("/api/v1/catalog?cropId=maize").expect(400);
  assert.deepEqual(catalog.body, validationBody("cropId", "Unknown field."));
  const listing = await request(app).post("/api/v1/listings?extra=value").send(listingInput).expect(400);
  assert.deepEqual(listing.body, validationBody("extra", "Unknown field."));
});

test("catalog rejects an unknown parameter after 1000 empty query separators", async () => {
  const response = await request(app).get(`/api/v1/catalog?${"&".repeat(1000)}extra=value`).expect(400);
  assert.deepEqual(response.body, validationBody("extra", "Unknown field."));
});

test("buyer queries reject repeated fields hidden behind 1000 empty separators", async () => {
  for (const field of ["cropId", "countyId", "quantityKg", "quantity%4Bg"]) {
    const response = await request(app)
      .get(`/api/v1/buyer-requests?cropId=maize&countyId=kisumu&quantityKg=50${"&".repeat(1000)}&${field}=0`)
      .expect(400);
    assert.deepEqual(response.body, validationBody(field.replace("%4B", "K"), "Must be a single value."));
  }
});

test("buyer and listing routes reject unknown parameters after empty query separators", async () => {
  const query = `${"&".repeat(1000)}extra=value`;
  const search = await request(app)
    .get(`/api/v1/buyer-requests?cropId=maize&countyId=kisumu&quantityKg=50&${query}`).expect(400);
  assert.deepEqual(search.body, validationBody("extra", "Unknown field."));
  const listing = await request(app).post(`/api/v1/listings?${query}`).send(listingInput).expect(400);
  assert.deepEqual(listing.body, validationBody("extra", "Unknown field."));
});

test("buyer queries reject excessive supplied parameters", async () => {
  const response = await request(app).get("/api/v1/buyer-requests")
    .query({ cropId: "maize", countyId: "kisumu", quantityKg: Array(1001).fill("50") }).expect(400);
  assert.deepEqual(response.body, validationBody("quantityKg", "Must be a single value."));
});

test("GET API endpoints reject request bodies", async () => {
  for (const path of ["/api/v1/catalog", "/api/v1/buyer-requests?cropId=maize&countyId=kisumu&quantityKg=50"]) {
    const response = await request(app).get(path).send({ unexpected: true }).expect(400);
    assert.deepEqual(response.body, validationBody("body", "GET requests must not include a body."));
  }
});

test("invalid HTTP requests never call the shared services", async () => {
  let calls = 0;
  const services: SharedServices = {
    async getCatalog() { calls++; return getCatalog(); },
    async createListing() { calls++; throw new Error("Must not be called"); },
    async findBuyerRequests() { calls++; return []; },
  };
  const application = createApp({ services });
  await request(application).get("/api/v1/catalog?extra=value").expect(400);
  await request(application).post("/api/v1/listings").send({ ...listingInput, id: "client-id" }).expect(400);
  await request(application).get("/api/v1/buyer-requests").query({ ...searchQuery, quantityKg: "50kg" }).expect(400);
  await request(application).get(`/api/v1/catalog?${"&".repeat(1000)}extra=value`).expect(400);
  await request(application).get(`/api/v1/buyer-requests?cropId=maize&countyId=kisumu&quantityKg=50${"&".repeat(1000)}&quantityKg=0`).expect(400);
  await request(application).post(`/api/v1/listings?${"&".repeat(1000)}extra=value`).send(listingInput).expect(400);
  assert.equal(calls, 0);
});

test("unknown API paths return the JSON 404 without adding alternate or price routes", async () => {
  for (const path of ["/api/v1/unknown", "/api/v1/buyers/search", "/api/v1/market-prices", "/api/v1/prices"]) {
    const response = await request(app).get(path).expect(404).expect("Content-Type", /json/);
    assert.deepEqual(response.body, { error: { code: "NOT_FOUND", message: "API route not found." } });
  }
});

test("service validation failures use the same HTTP validation envelope", async () => {
  const services = createSyntheticDemoService();
  services.createListing = async () => { throw new ValidationError([{ field: "quantityKg", message: "Rejected by service." }]); };
  const response = await request(createApp({ services })).post("/api/v1/listings").send(listingInput).expect(400);
  assert.deepEqual(response.body, validationBody("quantityKg", "Rejected by service."));
});

test("unexpected failures on every API operation return a generic error without internal details", async () => {
  const fail = async (): Promise<never> => { throw new Error("Private credential and storage details"); };
  const application = createApp({ services: { getCatalog: fail, createListing: fail, findBuyerRequests: fail } });
  const responses = [
    await request(application).get("/api/v1/catalog").expect(500),
    await request(application).post("/api/v1/listings").send(listingInput).expect(500),
    await request(application).get("/api/v1/buyer-requests").query(searchQuery).expect(500),
  ];
  for (const response of responses) {
    assert.deepEqual(response.body, { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } });
  }
});
