# SokoLink shared API contract

**Status: APPROVED — implementation specification.**

Prepared by Wellington for INFO 4505 Milestone 4, November 15, 2026.

**Team approval received:** November 16, 2026. Section 10 records the approved
decisions and remaining implementation choices. Approval applies to the design;
it does not mark implementation or testing complete.

The repository currently implements only `GET /health`, returning
`{"status":"ok"}`. Every `/api/v1` endpoint, model, service, fixture, and channel
flow below is specified for implementation and remains unimplemented. Prices are
an optional extension to the minimum demo. This contract adds no runtime code.

## 1. Shared architecture and responsibilities

Use the existing Node.js 24/TypeScript/Express foundation. Future JSON routes and
both channel adapters call the same service functions inside that process:

```text
JSON API routes ───────┐
USSD adapter ──────────┼── Shared services ── Shared data storage
WhatsApp adapter ──────┘
```

| Shared backend — Wellington leads | Channel adapters — Samuel/USSD, Fiifi/WhatsApp |
| --- | --- |
| Own the canonical crop/county catalog and validate domain inputs | Present catalog choices and map menu selections to canonical IDs |
| Create listings and generate their IDs/timestamps | Collect crop, county, and quantity; manage conversation steps/reset |
| Apply one matching rule and deterministic result order | Parse channel payloads and format short responses |
| Own buyer/price data and its provenance | Display the shared results and mandatory synthetic-data warning |
| Return consistent validation failures | Handle transport verification, retries, and duplicate deliveries |

Adapters must not keep independent buyer datasets or implement matching rules.
They call services directly rather than making HTTP requests to their own server.
HTTP routes expose those services for contract tests and diagnostic clients.
Future `/webhooks/ussd` and `/webhooks/whatsapp` remain separate channel transport
endpoints outside `/api/v1`.
Conversation state is separate from a farmer listing. Storage technology remains
undecided; SQLite is a candidate, not an approved selection. Database code and
provider webhooks remain unimplemented.

## 2. Canonical values and data models

**Approved demo scope:** dry maize in Kisumu County, English prompts, kilograms.
These are synthetic engineering fixtures, not research findings or evidence of
real demand. Menu option `1` and display labels are not backend identifiers.

| Meaning | Canonical value |
| --- | --- |
| Crop | `maize` — display label `Dry maize` |
| County | `kisumu` — display label `Kisumu County` |
| Quantity | `quantityKg` / `minQuantityKg`, measured in kg |
| Price | `pricePerKgKes`, measured in Kenyan shillings per kg |
| Listing channel | `ussd` or `whatsapp` |
| Demo provenance | `sourceType: "synthetic_demo"`; success envelopes use `dataMode: "demo"` |

TypeScript-style definitions describe the approved wire/service values; they are
not implementations. All fields are required unless marked `?`. Required nullable
fields must be present with `null`, rather than omitted or filled with invented
source information. The ID unions describe only the approved first catalog.

```typescript
type CropId = "maize";
type CountyId = "kisumu";
type SourceChannel = "ussd" | "whatsapp";
type DataMode = "demo";

interface Crop {
  id: CropId;
  label: string;
}

interface County {
  id: CountyId;
  label: string;
}

interface Catalog {
  crops: Crop[];
  counties: County[];
}

interface CreateListingInput {
  cropId: CropId;
  countyId: CountyId;
  quantityKg: number;
  sourceChannel: SourceChannel;
}

interface FarmerListing extends CreateListingInput {
  id: string;
  createdAt: string; // Server-generated ISO 8601 UTC timestamp.
}

interface BuyerRequest {
  id: string;
  cropId: CropId;
  countyId: CountyId;
  minQuantityKg: number;
  displayName: string;
  status: "active" | "inactive";
  sourceType: "synthetic_demo";
}

interface MarketPrice {
  id: string;
  cropId: CropId;
  countyId: CountyId;
  marketName: string;
  pricePerKgKes: number;
  priceType: "wholesale" | "retail";
  currency: "KES";
  unit: "kg";
  sourceType: "synthetic_demo";
  observedAt: null; // Fabricated data has no real observation date.
  sourceUrl: null;  // No real external source is claimed.
}

interface BuyerSearchInput {
  cropId: CropId;
  countyId: CountyId;
  quantityKg: number;
}

interface MarketPriceQuery {
  cropId: CropId;
  countyId: CountyId;
}

interface ValidationIssue {
  field: string;
  message: string;
}

interface ErrorResponse {
  error: {
    code: "VALIDATION_ERROR" | "INVALID_JSON" | "NOT_FOUND" | "INTERNAL_ERROR";
    message: string;
    details?: ValidationIssue[]; // Present for VALIDATION_ERROR only.
  };
}
```

IDs on listings, buyers, and prices are unique opaque strings. Example IDs below
are fixture identifiers; clients must not generate listing IDs or rely on their
format. No model contains phone numbers, names of farmers, exact addresses, buyer
contact details, or a claim that a buyer is verified.

There are no optional listing/search request fields in this version. Real KAMIS
observations are deferred: supporting them would require an agreed model extension
with actual source URL, observation date, retrieval date, and provenance. The
synthetic-only `MarketPrice` above must not be used to represent real observations.

## 3. Validation rules

- `cropId` and `countyId` must exactly match a current catalog ID. Do not silently
  lowercase, guess, or treat a label such as `Kisumu County` as an ID.
- `quantityKg` and seeded `minQuantityKg` must be finite integers from **1 through
  10,000 inclusive**. This approved cap is a demo policy, not a claim about typical
  farm output. Decimals are rejected.
- JSON listing bodies must contain a numeric `quantityKg`, not a string, boolean,
  array, or `null`. All four `CreateListingInput` fields are required.
- HTTP quantity query values are digit strings, converted to numbers before
  domain validation. Reject fractions, signs, exponent notation, and partial
  values such as `50kg`; do not partially parse them as `50`.
- Channel adapters may trim quantity text, then apply the same digit-only parsing
  before calling a service. Domain services still validate every call at runtime.
- Reject missing/extra body fields and missing/extra/repeated query fields with
  `400`. The listing body must be a JSON object; scalar fields cannot be arrays,
  objects, or `null`. GET endpoints accept only their documented scalar query
  fields and no request body.
- `sourceChannel` must be `ussd` or `whatsapp`. The adapter supplies its own value.
  IDs and timestamps are server-generated and are rejected if supplied in a
  listing creation request.
- Seed records must use known IDs, unique record IDs, nonempty display labels,
  and the declared status/source enums. Prices must be finite positive KES/kg
  numbers with at most two decimal places. Synthetic prices use `null` provenance
  dates/URLs; dates must not imply an actual market observation.

Return a validation error before creating a listing or searching data. A valid
quantity below every buyer's minimum is not a validation error.

## 4. HTTP endpoints and exact examples

All success/error bodies below are JSON with `Content-Type: application/json`.
POST clients send `Content-Type: application/json`; GET requests have no JSON
body. All success envelopes include `dataMode: "demo"`. Examples show the complete
specified bodies, not evidence that these routes currently exist.

| Method and path | Required input | Success |
| --- | --- | --- |
| `GET /api/v1/catalog` | None | `200`, `{ crops, counties, dataMode }` |
| `POST /api/v1/listings` | JSON `CreateListingInput` | `201`, `{ listing, dataMode }` |
| `GET /api/v1/buyer-requests` | Query `cropId`, `countyId`, `quantityKg` | `200`, `{ requests, dataMode }` |
| `GET /api/v1/market-prices` | Query `cropId`, `countyId` | `200`, `{ prices, dataMode }`; optional demo feature |

There are no listing-read/update/delete routes, buyer-management routes, accounts,
transactions, pagination, or live price ingestion in this minimal contract.
Searches do not require a listing ID and do not create or modify listings.

### Catalog

Request: `GET /api/v1/catalog`

Response: `200 OK`. Both catalog arrays are ordered by ID ascending.

```json
{
  "crops": [{ "id": "maize", "label": "Dry maize" }],
  "counties": [{ "id": "kisumu", "label": "Kisumu County" }],
  "dataMode": "demo"
}
```

### Create a farmer demo listing

Request: `POST /api/v1/listings`

```json
{
  "cropId": "maize",
  "countyId": "kisumu",
  "quantityKg": 50,
  "sourceChannel": "ussd"
}
```

Response: `201 Created`. The ID and timestamp are illustrative server outputs.
The WhatsApp request has the same fields with `sourceChannel: "whatsapp"`.

```json
{
  "listing": {
    "id": "listing-demo-001",
    "cropId": "maize",
    "countyId": "kisumu",
    "quantityKg": 50,
    "sourceChannel": "ussd",
    "createdAt": "2026-11-15T12:00:00.000Z"
  },
  "dataMode": "demo"
}
```

Creation records a demo listing; it does not place an order or notify a buyer.
POST is not idempotent: repeating it may create another listing. Duplicate
delivery handling belongs to the channel/session behavior in section 8.

### Search matching buyer requests

Request: `GET /api/v1/buyer-requests?cropId=maize&countyId=kisumu&quantityKg=50`

Response: `200 OK`.

```json
{
  "requests": [
    {
      "id": "buyer-demo-001",
      "cropId": "maize",
      "countyId": "kisumu",
      "minQuantityKg": 25,
      "displayName": "SYNTHETIC Buyer A (not a real buyer)",
      "status": "active",
      "sourceType": "synthetic_demo"
    }
  ],
  "dataMode": "demo"
}
```

Request: `GET /api/v1/buyer-requests?cropId=maize&countyId=kisumu&quantityKg=10`

Response: `200 OK`. The IDs and quantity are valid, but 10 kg is below 25 kg.

```json
{
  "requests": [],
  "dataMode": "demo"
}
```

### Retrieve an optional synthetic market price

Request: `GET /api/v1/market-prices?cropId=maize&countyId=kisumu`

Response: `200 OK`, when the optional price endpoint is implemented.

```json
{
  "prices": [
    {
      "id": "price-demo-001",
      "cropId": "maize",
      "countyId": "kisumu",
      "marketName": "SYNTHETIC Kisumu demo market",
      "pricePerKgKes": 55,
      "priceType": "wholesale",
      "currency": "KES",
      "unit": "kg",
      "sourceType": "synthetic_demo",
      "observedAt": null,
      "sourceUrl": null
    }
  ],
  "dataMode": "demo"
}
```

The market name, classification, and amount are fabricated. They identify no
verified market and are not a buyer offer. For any valid catalog pair without a
price record, return `200` with `{"prices":[],"dataMode":"demo"}`. Unknown IDs still
return `400`. Display **"SYNTHETIC sample price: KES 55/kg (not live or verified)"**.
Keep prices separate from matching; an absent price must not prevent buyer search.
If prices are deferred, this endpoint remains unimplemented and is not claimed in
the milestone demonstration.

## 5. Error contract

### Unknown crop ID — 400

Request: `GET /api/v1/buyer-requests?cropId=beans&countyId=kisumu&quantityKg=50`

`beans` is outside the approved demo catalog, even though beans exist in the real
world. Response: `400 Bad Request`.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [{ "field": "cropId", "message": "Unknown cropId. Use the catalog." }]
  }
}
```

### Unknown county ID — 400

Request: `GET /api/v1/buyer-requests?cropId=maize&countyId=nairobi&quantityKg=50`

`nairobi` is outside this demo catalog. Response: `400 Bad Request`.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [{ "field": "countyId", "message": "Unknown countyId. Use the catalog." }]
  }
}
```

### Invalid quantity — 400

Request: `POST /api/v1/listings`

```json
{
  "cropId": "maize",
  "countyId": "kisumu",
  "quantityKg": 0,
  "sourceChannel": "whatsapp"
}
```

Response: `400 Bad Request`. No listing is created.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [{ "field": "quantityKg", "message": "Must be an integer from 1 to 10000 kg." }]
  }
}
```

For other field failures use the same validation envelope, a nonempty `details`
array, and the affected field name. Clients use `code`/`field`, not message text,
for control flow. Missing fields use `Required field.`; extra fields use
`Unknown field.`; repeated/non-scalar query values use `Must be a single value.`.

### Malformed JSON, unknown route, unexpected failure

A malformed JSON POST body returns `400 Bad Request`:

```json
{
  "error": {
    "code": "INVALID_JSON",
    "message": "Request body must be valid JSON."
  }
}
```

An unknown API path, for example `GET /api/v1/unknown`, returns `404 Not Found`:

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "API route not found."
  }
}
```

An unexpected service/storage failure returns `500 Internal Server Error`:

```json
{
  "error": {
    "code": "INTERNAL_ERROR",
    "message": "Something went wrong. Please try again."
  }
}
```

Do not expose stack traces, credentials, SQL, or personal data. Validation errors
are not `404`; empty search results are not `404` or `500`. These JSON error
envelopes apply to the specified API routes, not automatically to provider webhooks
or the existing foundation's default Express responses.

## 6. Deterministic matching and service signatures

Validate inputs first. Then return every buyer request satisfying all four rules:

1. `status === "active"`.
2. `request.cropId === input.cropId`.
3. `request.countyId === input.countyId` (exact county, no distance calculation).
4. `input.quantityKg >= request.minQuantityKg` (the threshold is inclusive).

Sort by `id` ascending using ASCII string order, independently of insertion order
or channel. For this tiny fixture return the complete array; no pagination or
ranking is needed. Prices are filtered by exact crop/county and also ordered by ID.
Searches are read-only. A county match does not establish proximity, transport
cost, willingness to buy, verified demand, or a completed transaction.

Approved shared service boundary:

```typescript
declare function getCatalog(): Promise<Catalog>;
declare function createListing(input: CreateListingInput): Promise<FarmerListing>;
declare function findBuyerRequests(input: BuyerSearchInput): Promise<BuyerRequest[]>;
declare function getMarketPrices(input: MarketPriceQuery): Promise<MarketPrice[]>;
```

All services validate their inputs, including direct adapter calls. Validation
failures reject with an error carrying `code: "VALIDATION_ERROR"` and
`details: ValidationIssue[]`; HTTP routes translate this to section 5. Unexpected
failures propagate for generic handling. Adapters show a channel-appropriate
validation prompt or generic failure message instead of exposing raw errors.

Services return domain objects/arrays. HTTP routes add the documented envelope and
`dataMode: "demo"`; channel adapters format those same objects as text. The fixed
demo mode and synthetic-source warning apply to direct service results too.
After collecting valid inputs, each adapter calls `createListing()` once, then
`findBuyerRequests()` using the same crop, county, and quantity. New listing IDs,
timestamps, and `sourceChannel` can differ between channels; buyer IDs cannot.

## 7. One synthetic demonstration scenario

**Scenario:** A tester represents a farmer offering 50 kg of dry maize in Kisumu
County and searches for buyer requests. This is a role-play, not evidence of a real
farmer, buyer, recruitment session, or market observation.

The approved fixture consists of the section 4 catalog, the single
`buyer-demo-001` record (minimum 25 kg), and optionally `price-demo-001` (fabricated
KES 55/kg). No seed file or database is created by this document.

Expected outcomes, to test only after implementation:

| Input or condition | Expected result |
| --- | --- |
| `maize`, `kisumu`, 50 kg | `buyer-demo-001` |
| Same IDs, 25 kg | `buyer-demo-001` — boundary included |
| Same IDs, 10 kg | Valid search; empty buyer array |
| Unknown crop/county | Validation error, HTTP `400` |
| 0, negative, decimal, or above-cap quantity | Validation error, HTTP `400` |
| Buyer marked inactive in a test fixture | Empty buyer array |
| Same valid input through both adapters | Identical buyer IDs and synthetic-data warning |

Every displayed buyer result must say **"SYNTHETIC DEMO — not a real buyer"**.
The optional price must say **"SYNTHETIC sample price — not live or verified"**.
Do not describe these records as verified demand, a current KAMIS price, an actual
offer, or a successful farmer-to-buyer connection.

## 8. Minimal channel interactions

Both channels use the same sequence: **crop → county → quantity → buyer results**.
The first demo goes straight to crop selection; a separate welcome/action menu
and separate price-search branch are deferred. Labels come from `getCatalog()`.

### USSD — Samuel leads

The callback's cumulative `text` is mapped to catalog IDs; it is not itself a crop
or county ID. Example response bodies use literal newlines represented by `\n`:

| Incoming cumulative `text` | Response |
| --- | --- |
| `""` | `CON SokoLink SYNTHETIC DEMO\nCrop:\n1. Dry maize` |
| `"1"` | `CON County:\n1. Kisumu County` |
| `"1*1"` | `CON Quantity in kg (whole number, 1-10000)?` |
| `"1*1*50"` | `END SYNTHETIC DEMO: buyer-demo-001, min 25 kg. Not a real buyer.` |

Responses are plain text with `CON ` to continue and `END ` to finish. Invalid
input ends with a short explanation and request to restart. A zero-match response
is `END SYNTHETIC DEMO: No matching buyer requests for this quantity.` Unexpected
failures end with a generic try-again message. Do not create a listing while the
user is still entering incomplete or invalid data. Redial starts a new task.

### WhatsApp — Fiifi leads

```text
Tester: hi
Bot: SokoLink SYNTHETIC DEMO. Choose crop: 1. Dry maize
Tester: 1
Bot: Choose county: 1. Kisumu County
Tester: 1
Bot: Quantity in kg (whole number, 1-10000)?
Tester: 50
Bot: SYNTHETIC DEMO: buyer-demo-001, minimum 25 kg. Not a real buyer.
```

Store the selected crop and county between messages. Invalid input repeats the
current prompt without advancing. Valid input with no matches displays the same
zero-match meaning as USSD. `reset` or `start` clears the task and returns to crop
selection; a greeting after a completed task also starts again. Do not collect a
name or phone number as a listing field.

**Approved session/retry behavior:** expire WhatsApp task state after
15 minutes of inactivity; the next message explains expiry and restarts at crop.
Provider USSD session lifetime is separate. Track processed WhatsApp message IDs
and completed USSD session IDs so duplicate deliveries do not create another
listing or advance the flow twice; a retry reuses the prior outcome. If search
fails after listing creation, retain the created listing ID when retrying that
task. Storage, deduplication retention, and restart behavior remain open; no
durable exactly-once guarantee is claimed. Keep transport identifiers out of
public models and evidence, with short retention and no raw-phone logging.

When included, prices can be shown after the buyer result without changing matching
or the three inputs. They must keep their own synthetic label. If WhatsApp is only
simulated, label it as simulated in Milestone 4 evidence.

## 9. Relationship to IMPLEMENTATION_PLAN.md

This document is the approved source for API shapes, validation, service
signatures, matching, and channel behavior. [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)
tracks implementation tasks, setup, evidence, and Milestone 4 coordination. Its
examples and scope have been reconciled with this specification.

Future changes to this contract must be coordinated with both channel owners and
recorded as a team decision. Technology choices and optional work listed below
remain distinct from the approved API behavior.

## 10. Team approval and remaining implementation decisions

**The team approved this contract on November 16, 2026.** The following policies
are approved for implementation; none is a claim that the feature is implemented.

| Decision | Approved specification | Status |
| --- | --- | --- |
| Crop/location and evidence wording | One synthetic dry-maize/Kisumu scenario; English | Approved |
| Canonical catalog, endpoints, models, service signatures, errors | Sections 2–6, including unknown-ID `400` and empty-result `200` | Approved |
| Quantity decimals and cap | Whole kg only, 1–10,000 inclusive | Approved |
| Session behavior and duplicate deliveries | 15-minute WhatsApp inactivity expiry, reset/start, reuse completed outcomes | Approved |
| Storage/retention policy | Keep the implementation small and document its limits; storage technology, deduplication retention, and restart behavior remain undecided; no durable guarantee | Approved deferral; no technology selected |
| Prices in the minimum demo | Buyer search is the minimum; prices are optional and always synthetic if included | Approved |
| Listing creation and direct HTTP retries | One creation per completed channel task; POST has no idempotency key | Approved |
| Interaction wording/navigation | The complete three-input flows in section 8 | Approved |

Remaining choices, without reopening the approved behavior:

- **Persistence technology and schema:** Wellington + Fiifi, with Samuel on session
  needs. SQLite and any database client remain candidates, not approved selections.
- **Session storage, deduplication retention, and restart behavior:** Samuel + Fiifi
  + Wellington, with Amy on retention/privacy. The 15-minute WhatsApp task timeout
  is already approved; it does not determine message-ID retention or durability.
- **Optional price work for Milestone 4:** the team still needs to decide whether
  to implement and show it for this checkpoint. Buyer search does not depend on it.
- **Live test setup:** confirm provider access, test-server location, and HTTPS
  tunnel owner before claiming a live integration.

Real KAMIS observations remain outside this contract and require a later approved
extension. Until routes/services/adapters exist and checks pass, report them as
approved design awaiting implementation.
