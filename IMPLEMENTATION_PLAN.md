# SokoLink — Implementation Design & Team Checklist

**INFO 4505/5505 · Fall 2026**
**Team:** Amy Oduor, Wellington Mapise, Samuel Tawiah, Fiifi Botchway
**Version:** 0.2 (implementation plan aligned with the approved API contract)
**Prepared:** November 15, 2026
**Updated:** November 16, 2026
**API contract approved:** November 16, 2026 — [API_CONTRACT.md](API_CONTRACT.md)
**Milestone 4 checkpoint:** Monday, November 16, 2026 — progress report and presentation

> **How to use this file:** Track work and link its reviewed artifact or issue/PR next to each checkbox. Checked design tasks record approval; they do not imply runtime implementation. [API_CONTRACT.md](API_CONTRACT.md) is the source for API shapes and behavior. Keep this plan current when scope, ownership, or deadlines change.

**Verified repository state:** The Express foundation, shared domain types, canonical catalog, reusable input validation, and their automated tests exist. `GET /health` remains the only HTTP endpoint. Listing creation, buyer matching, price lookup, all `/api/v1` routes, seed data, database code, USSD, and WhatsApp remain unimplemented. Persistence technology, including whether to use SQLite, is undecided. The approved API contract is unchanged; current implementation progress is recorded here.

---

## 0. The short version — read this first

**Goal:** Prototype **one realistic farmer-to-buyer search task** for Kenyan smallholder farmers, accessible through (1) basic-phone **USSD** and (2) **WhatsApp**. Both channels will use **one shared backend and the same explicitly synthetic demo data**. The approved scenario is dry maize in Kisumu County, with English prompts and whole kilograms. The project also investigates access, usability, trust, and what low-bandwidth technology can and cannot solve.

**Critical path:** Approved contract → choose the minimal persistence approach and seed synthetic buyer requests → implement shared services and API endpoints → connect USSD and WhatsApp adapters → perform labeled tests → capture evidence for Milestone 4. Both channel owners can start fixture-based flows against the approved contract in parallel.

**Interviews and live KAMIS access do not block the demo.** Buyer search is the minimum; synthetic market prices are optional. Real market observations require a later contract extension. If research justifies changing the approved flow, record a team decision and design iteration.

**What Monday's milestone is:** A **five-page progress report and 10-minute slides**, coordinated by Wellington, containing *verified* progress, early findings, screenshots, limitations, timeline, and contribution log. A fully deployed production system is **not** a prerequisite to accurately reporting progress. Do not claim integrations or user studies are complete if they are not.

### Definition of a minimally useful demo

- [ ] A tester can enter **crop, county/region, and quantity** in one channel.
- [ ] The backend returns active buyer requests matching the crop, exact county, and inclusive minimum-quantity rule.
- [ ] The user sees a **SYNTHETIC DEMO** buyer summary and, if included, a **SYNTHETIC sample price — not live or verified**. Fabricated price observation dates and source URLs are `null`.
- [ ] The same task and matching results are demonstrable via **USSD simulator** and **WhatsApp test number** (if WhatsApp credentials/setup permit); otherwise clearly state which channel was simulated.
- [ ] The runnable flow handles invalid input, zero matches, and failures as specified in the approved contract.
- [ ] The team can show screenshots, test logs, GitHub PRs, and known limitations; all demo data is labeled.

### Explicitly out of scope for the Monday checkpoint

Payments, real transactions, automatic real buyer verification, production farmer onboarding, live geolocation/distance matching, account authentication, multilingual support beyond a basic agreed flow, high-availability deployment, and scraping KAMIS without confirming terms/permission. These can be considered later if time and evidence allow.

---

## 1. Ownership and interfaces between teammates

These are the leads and collaborations in **Milestone 3**; they are not exclusive ownership of the code.

| Workstream | Accountable teammates | What they hand off |
| --- | --- | --- |
| Research/scope and platform comparison | **Amy + Fiifi** | Agreed crop/region/scenario; evidence and caveats; research summary |
| Recruitment and interview protocol | **Amy + Samuel** | Approved protocol/status; do not imply recruitment approval without confirmation |
| Interviews / secondary evidence | **Amy + Fiifi** | Findings or clearly labeled secondary-evidence fallback |
| **Data model, API, user flows** | **Wellington + Samuel**, with Fiifi + Amy review | Approved [API_CONTRACT.md](API_CONTRACT.md); coordinated changes |
| **USSD prototype** | **Samuel + Wellington** | `/webhooks/ussd` flow, simulator evidence, navigation metrics |
| **WhatsApp prototype** | **Fiifi + Wellington** | `/webhooks/whatsapp` flow, test evidence, parity with USSD |
| **Backend, database, KAMIS assessment** | **Wellington + Fiifi** | Shared endpoints, seed storage, price provenance notes, unit/API tests |
| Evaluation | **Samuel + Amy** | Test protocol, outcome records, who tested (real farmer vs proxy vs simulator) |
| **Milestone 4 coordination** | **Wellington (all contribute)** | Integrated five-page report, 10-minute slide deck, contributions, evidence |
| Final iterations/analysis | **Fiifi coordinates (all contribute)** | Iteration log and final analysis, targeted by Dec 9 |

**Working code boundaries:**

- **Wellington:** own `src/domain/`, `src/services/`, database schema + seed data, shared API contract and integration checks; coordinate M4.
- **Samuel:** own `src/channels/ussd/` and tests, with Wellington reviewing/integrating.
- **Fiifi:** own `src/channels/whatsapp/`, with Wellington helping wire the same domain service; jointly review backend/KAMIS.
- **Amy:** lead research synthesis, evidence integrity, recruiting/evaluation context and M4 findings sections; Samuel assists evaluation.

These boundaries follow the shared-backend/channel ownership. Record concrete tasks and later ownership changes in GitHub; they are not exclusive ownership of the code.

---

## 2. Approved scope and remaining implementation choices

The team approved [API_CONTRACT.md](API_CONTRACT.md) on **November 16, 2026**. Follow these decisions during implementation; coordinate any contract change with both channel owners.

| Decision | Specification | Status / owner |
| --- | --- | --- |
| Initial crop | **Dry maize**, canonical ID `maize` | **Approved** — team |
| Initial county | **Kisumu County**, canonical ID `kisumu` | **Approved** — team |
| Primary task | Crop → county → quantity → matching buyer requests; one demo listing per completed channel task | **Approved** — team |
| Quantity | Whole **kg**, 1–10,000 inclusive; decimals rejected | **Approved** — team |
| Matching | Active buyer, same crop, exact county, quantity at least the buyer minimum; IDs sorted ascending | **Approved** — team |
| Application stack | **Node.js 24 + TypeScript + Express**, one application | **Existing foundation** — Wellington |
| Persistence technology | Undecided; SQLite is a candidate, not an approved selection | **Open** — Wellington + Fiifi, Samuel on session needs |
| Demo data | `synthetic_demo` buyers; `dataMode: "demo"` on every `/api/v1` success envelope | **Approved** — team |
| Prices | Optional synthetic extension; buyer search does not depend on prices | **Approved policy**; whether to include in this checkpoint remains open — all |
| Language | **English** | **Approved** — team |
| API base and errors | `/api/v1`; unknown IDs `400`, valid empty search `200` | **Approved** — team |
| Session behavior | WhatsApp expires after 15 minutes of inactivity; reset/start; duplicate deliveries reuse prior outcomes | **Approved behavior** — Samuel + Fiifi + Wellington |
| Session storage, deduplication retention, restart behavior | Undecided; no durable exactly-once guarantee | **Open** — Samuel + Fiifi + Wellington, Amy on privacy/retention |
| Evidence labels | Distinguish simulator, test number, proxy, and real participant evidence; no implied farmer testing | **Approved limitation**; actual tests remain planned — Samuel + Amy |

**Scope limitation:** The crop/county and numeric fixtures are approved engineering demo choices. They are not research findings, verified buyer demand, or observed market prices.

---

## 3. Architecture: one backend, two thin adapters

**Approved target architecture; only `/health` is currently registered:**

```text
USSD callback          WhatsApp webhook          /api/v1 JSON routes
      |                       |                         |
USSD adapter           WhatsApp adapter                  |
      +-----------------------+-------------------------+
                              |
                     Shared domain services
              catalog | validation | listings | matching
                    optional synthetic prices
                              |
                    Shared persistence layer
                      technology undecided
```

**Rule:** Channel code must not implement its own matching logic or maintain a separate list of buyers. Both channel adapters call the same service. This is what makes a USSD-versus-WhatsApp comparison meaningful.

**Existing stack:** Node.js 24 is the configured target in `.nvmrc` and `package.json`. The foundation uses TypeScript with ES modules/NodeNext resolution, Express, and dotenv. Node's built-in test runner covers domain validation/catalog behavior; Supertest covers `/health`; `tsx` supports development and TypeScript tests. Domain validation uses built-in JavaScript checks without additional dependencies. Database code and business operations remain unimplemented, and no database client has been selected.

### Existing repository structure

```text
sokolink/
├── API_CONTRACT.md                 # Approved implementation specification
├── IMPLEMENTATION_PLAN.md          # Work status, setup, and evidence plan
├── README.md                       # Runnable foundation quickstart
├── .env.example                    # PORT=3000; no secrets
├── .nvmrc                          # Node.js 24 target
├── .gitignore
├── package.json
├── package-lock.json
├── tsconfig.json                   # Source and test type checking
├── tsconfig.build.json             # Application-only build
├── src/
│   ├── index.ts                    # Environment, port validation, listener
│   ├── app.ts                      # Express app and route registration
│   ├── domain/
│   │   ├── types.ts                # Approved shared model definitions
│   │   ├── catalog.ts              # Canonical catalog and getCatalog()
│   │   └── validation.ts           # Shared validators and ValidationError
│   ├── routes/health.ts            # GET /health
│   ├── db/.gitkeep                 # Placeholder only
│   ├── services/.gitkeep           # Placeholder only
│   └── channels/.gitkeep           # Placeholder only
└── tests/
    ├── catalog.test.ts
    ├── health.test.ts
    └── validation.test.ts
```

**Planned additions:** listing/matching/price services under `src/services/`, JSON business routes under `src/routes/`, synthetic buyer/price fixtures, and `src/channels/ussd/` / `src/channels/whatsapp/`. Persistence files depend on the storage decision. API/channel integration tests and a redacted `evidence/` manifest are also planned; none of these additions exists yet.

Never commit `.env`, `data/*.db`, raw phone numbers, participant recordings, or private research notes to a public repository. `evidence/` should contain only consented/redacted screenshots and non-identifying metrics.

---

## 4. Setup: what each teammate needs

### Shared tools (everyone who codes)

- [ ] Get access to **one GitHub repository** and a **GitHub Projects board** with `Backlog`, `In Progress`, `Review`, `Done`.
- [ ] Ensure every coding teammate has **Git**, **Node.js 24** (the project target), and **npm**.
- [ ] Install a code editor (VS Code is fine) and use a terminal.
- [ ] Install **Postman** or use `curl` to test JSON endpoints.
- [ ] Choose one owner for the public **HTTPS tunnel** during sandbox testing (e.g., ngrok), so callback URLs do not constantly change.
- [ ] Decide where the test server lives when it needs to receive public webhook requests (local computer + tunnel is sufficient for sandbox work).
- [ ] Keep credentials in local `.env` files. Share secrets **only through a secure approved channel**, never GitHub issues or iMessage screenshots.

### Existing foundation and local setup (Wellington + Fiifi)

The repository already contains the foundation; use the checked-in configuration and lockfile. [README.md](README.md) documents installation and development. Database and channel work remains planned.

- [x] Configure TypeScript for a Node.js server: ES modules, NodeNext resolution, and `.js` import specifiers (`tsconfig.json`, `tsconfig.build.json`).
- [x] Add `dev`, `build`, `start`, `typecheck`, and `test` scripts to `package.json`; tests use Node's built-in test runner with Supertest.
- [ ] Add `db:seed` after database initialization and seed code exists.
- [x] Create `GET /health` that returns `{"status":"ok"}` (`src/routes/health.ts`, `tests/health.test.ts`).
- [ ] Select persistence, then create the required initialization and deterministic synthetic seed workflow.
- [x] Add `.env.example`, `.gitignore`, `README.md`, and a manual test command (`npm test`).
- [ ] Record a base PR and one teammate's clone/install/start verification; verify seeding after that workflow exists. PR/reproduction evidence is not established by this checklist.

**Available foundation workflow:**

```bash
npm ci
cp .env.example .env
npm run dev
```

In another terminal, verify the foundation:

```bash
curl http://localhost:3000/health
npm run typecheck
npm test
npm run build
```

> `npm run dev`, `npm test`, `npm run typecheck`, and `npm run build` are implemented locally. `npm run db:seed` remains planned. No database or channel integration is implemented.

### Current and future environment configuration

The existing `.env.example` contains only:

```dotenv
PORT=3000
```

Future channel configuration is planned, not present or required for `/health`:

```dotenv
NODE_ENV=development
DATA_MODE=demo
PUBLIC_BASE_URL=https://your-tunnel-host.example

# Only required for real Meta test-number integration:
META_VERIFY_TOKEN=replace_locally
META_APP_SECRET=replace_locally
META_ACCESS_TOKEN=replace_locally
META_PHONE_NUMBER_ID=replace_locally
META_API_VERSION=use_version_from_your_meta_dashboard

# Africa's Talking USSD uses an inbound callback in the first phase.
# Add Africa's Talking credentials only if using other APIs that require them.
```

Persistence configuration depends on the storage choice. If SQLite is selected later, a path such as `DATABASE_PATH=./data/sokolink.db` may be added. Its inclusion here is not approval of SQLite. The approved API remains demo-only.

**Security:** `.env.example` is safe to commit because it holds placeholders; `.env` is not. Disable/test-restrict diagnostic endpoints when publishing a public tunnel.

### Africa's Talking sandbox (Samuel + Wellington)

- [ ] Create/access an Africa's Talking account and open its **Sandbox**.
- [ ] Create a **USSD channel/service code** in the sandbox.
- [ ] Implement `POST /webhooks/ussd` accepting form-encoded values `sessionId`, `serviceCode`, `phoneNumber`, `text`.
- [ ] Run the local server, then expose it via HTTPS, e.g. `ngrok http 3000`.
- [ ] Set callback to `https://<your-tunnel>/webhooks/ussd` in the sandbox dashboard.
- [ ] Use the **sandbox simulator** to test; do not describe sandbox testing as use on a physical basic handset.
- [ ] Return **plain text** starting with `CON ` to continue the menu and `END ` to terminate.
- [ ] Keep each response brief enough for a small phone display; handle unsupported input.

**Planned local callback test, after the route exists:**

```bash
curl -X POST http://localhost:3000/webhooks/ussd \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  --data-urlencode 'sessionId=demo-001' \
  --data-urlencode 'serviceCode=*123#' \
  --data-urlencode 'phoneNumber=+254700000000' \
  --data-urlencode 'text='
# Expected: a plain-text line beginning with CON
```

Africa's Talking documentation: <https://help.africastalking.com/en/articles/1170660-how-do-i-get-started-on-the-africa-s-talking-sandbox> and <https://africastalkingltd.gitbooks.io/mobile-communication-apis/content/node_js/programmer_level.html>.

### WhatsApp Cloud API test setup (Fiifi + Wellington)

- [ ] Obtain access to a **Meta developer app** with the WhatsApp Business Platform/API set up.
- [ ] In its dashboard, find the **test number**, **phone number ID**, **current supported Graph API version**, and the access token.
- [ ] Configure approved **test recipient numbers** as required by the current test setup.
- [ ] Implement `GET /webhooks/whatsapp` to check `hub.mode` and the agreed `hub.verify_token`, and echo `hub.challenge` when valid.
- [ ] Implement `POST /webhooks/whatsapp` to parse incoming messages, verify `X-Hub-Signature-256` using the **raw body** and app secret, deduplicate retries, and return HTTP 200 promptly.
- [ ] Send replies through `POST https://graph.facebook.com/{META_API_VERSION}/{META_PHONE_NUMBER_ID}/messages` using the bearer token.
- [ ] In Meta's dashboard, register the public HTTPS webhook URL and subscribe to the appropriate WhatsApp message events.
- [ ] Test with the configured test number; note test-account and messaging limitations.
- [ ] Keep initial conversations **user-initiated**; outside the 24-hour service window, Meta requires approved templates for business-initiated messages.

**If Meta integration stalls:** implement the same WhatsApp state machine using simulated incoming-message JSON and document clearly that the real webhook/send step remains unverified. Don't label a simulator as a live Cloud API integration.

Meta docs: <https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/> and <https://developers.facebook.com/docs/graph-api/webhooks/getting-started/>. Policy: <https://whatsappbusiness.com/policy/>.

### Optional synthetic prices and future KAMIS assessment (Wellington + Fiifi)

The minimum demo does not require prices. If included, this contract permits only synthetic prices; live data or authorized observations require a later approved contract extension.

- [ ] If prices are included, seed the approved synthetic fixture with `sourceType: "synthetic_demo"`, `observedAt: null`, `sourceUrl: null`, `currency: "KES"`, and `unit: "kg"`.
- [ ] Display `SYNTHETIC sample price — not live or verified`; never imply that the fabricated KES 55/kg is a real quote or buyer offer.
- [ ] For future work, inspect KAMIS fields (crop, grade, market, county, unit, wholesale/retail, date) and determine whether an **authorized, documented machine-readable access method** exists. Do **not** assume an official API or scrape without confirming terms/permission.
- [ ] Before using any real observation, agree on the model extension and record its **source URL, observation date, market, price type, currency, unit, and retrieval date**. A market observation is not automatically a buyer's offered price.

Public portal for investigation: <https://kamis.kilimo.go.ke/>. This plan **does not claim** KAMIS offers an API.

---

## 5. Approved shared data model and validation

Use the definitions in [API_CONTRACT.md, section 2](API_CONTRACT.md#2-canonical-values-and-data-models). The approved demo catalog contains `cropId = "maize"` (`Dry maize`) and `countyId = "kisumu"` (`Kisumu County`). Display labels and menu numbers are not backend IDs. All model fields are required unless explicitly marked optional in the contract; nullable fields remain present with `null`.

- [x] Implement the approved shared model definitions in [src/domain/types.ts](src/domain/types.ts); type checking includes their use by validators.
- [x] Implement `getCatalog(): Promise<Catalog>` with the approved IDs/labels and independent returned copies in [src/domain/catalog.ts](src/domain/catalog.ts); verified by [tests/catalog.test.ts](tests/catalog.test.ts).
- [x] Implement `validateCreateListingInput`, `validateBuyerSearchInput`, `validateMarketPriceQuery`, and `ValidationError` in [src/domain/validation.ts](src/domain/validation.ts); verified by [tests/validation.test.ts](tests/validation.test.ts).

These validators accept domain objects with numeric quantities and return typed values or throw `ValidationError` with `code: "VALIDATION_ERROR"`, message `Request validation failed.`, and field details. Future routes/adapters must perform the contract's digit-only text conversion before calling them. Numeric strings are rejected at this domain boundary; HTTP parsing/error mapping is not implemented here.

| Entity | Required fields | Important notes |
| --- | --- | --- |
| `FarmerListing` | `id`, `cropId`, `countyId`, `quantityKg`, `createdAt`, `sourceChannel` | Prototype listing created from the farmer's task; no public phone stored |
| `BuyerRequest` | `id`, `cropId`, `countyId`, `minQuantityKg`, `displayName`, `status`, `sourceType` | Status `active` or `inactive`; source only `synthetic_demo`; no real contacts or verification claims |
| `MarketPrice` | `id`, `cropId`, `countyId`, `marketName`, `pricePerKgKes`, `priceType`, `currency`, `unit`, `observedAt`, `sourceType`, `sourceUrl` | Optional feature; source only `synthetic_demo`; `currency: "KES"`, `unit: "kg"`, `observedAt: null`, `sourceUrl: null` |
| Crop/county catalog | `crops` and `counties`, each containing `{ id, label }` entries | Arrays sorted by ID; currently one crop and one county |

**Internal storage candidates, not approved API models:** conversation sessions may need an ID, channel, state, collected inputs, and update time; anonymous test events may need an ID, channel, step, timestamp, and pseudonymous session ID. Their schemas and storage remain undecided. The approved WhatsApp inactivity expiry is 15 minutes; message-ID retention and restart behavior still need implementation decisions. Keep raw phone numbers and participant identities out of public records and evidence.

**Matching rule v1:** Validate input, then return active buyer requests with the same crop, exact county, and `input.quantityKg >= buyer.minQuantityKg`. Sort all results by ID ascending using ASCII string order. Searches are read-only and do not require a listing ID. A valid search with no qualifying requests returns an empty array. **County match is not actual travel distance**; never call it verified "nearby" matching. Prices do not affect matching.

**Validation:** Quantities and buyer minimums must be finite whole numbers from **1 through 10,000 kg inclusive**; decimals are rejected in both channels. Crop/county IDs must exactly match the catalog. Listing JSON uses a numeric quantity; query/channel text uses digit-only parsing before shared validation. Reject missing/extra fields and repeated/non-scalar query values. Unknown IDs return `400`; valid inputs with no matches return `200`. See contract section 3 for the complete rules. No names or exact addresses are needed.

### Example *synthetic* seed record

```json
{
  "id": "buyer-demo-001",
  "cropId": "maize",
  "countyId": "kisumu",
  "minQuantityKg": 25,
  "displayName": "SYNTHETIC Buyer A (not a real buyer)",
  "status": "active",
  "sourceType": "synthetic_demo"
}
```

A price fixture may use `pricePerKgKes: 55` **only when visibly marked as fabricated demo data**; don't present any invented number as a real market observation.

---

## 6. Approved API contract v1 — implementation pending

**Source:** [API_CONTRACT.md](API_CONTRACT.md), approved November 16, 2026. JSON requests/responses for `/api/v1`; all success envelopes include `dataMode: "demo"`. Only `/health` currently exists. The USSD callback will return plain text; WhatsApp transport endpoints will use Meta's payloads separately from the shared API.

| Method + path | Input | Output | Owner |
| --- | --- | --- | --- |
| `GET /health` | none | `{ "status": "ok" }` — **implemented** | Wellington |
| `GET /api/v1/catalog` | none | `200`, `{ crops: [...], counties: [...], dataMode: "demo" }` — planned | Wellington + Samuel |
| `POST /api/v1/listings` | `{ cropId, countyId, quantityKg, sourceChannel }` | `201`, `{ listing: { id, ... }, dataMode: "demo" }` — planned | Wellington + Fiifi |
| `GET /api/v1/buyer-requests?cropId=...&countyId=...&quantityKg=...` | validated query | `200`, `{ requests: [...], dataMode: "demo" }` — planned | Wellington + Fiifi |
| `GET /api/v1/market-prices?cropId=...&countyId=...` | validated query | `200`, `{ prices: [...], dataMode: "demo" }` — optional, unimplemented | Wellington + Fiifi |
| `POST /webhooks/ussd` | form-encoded AT callback | `CON ...` or `END ...` — planned | Samuel + Wellington |
| `GET /webhooks/whatsapp` | Meta verification query | challenge or 403 — planned | Fiifi + Wellington |
| `POST /webhooks/whatsapp` | Meta event | 200 after verified receipt; send response separately — planned | Fiifi + Wellington |

**Important architectural choice:** The adapters should call **shared service functions directly** in the same Node process. The `/api/v1` endpoints simply expose those services for tests/diagnostics. Do **not** make a USSD handler call its own server over HTTP; that adds failure points for no benefit.

The approved service boundary is `getCatalog()`, `createListing(input)`, `findBuyerRequests(input)`, and `getMarketPrices(input)`, with the exact typed signatures in contract section 6. `getCatalog()` is implemented in `src/domain/catalog.ts`; listing creation, buyer matching, and price lookup remain unimplemented. Reusable validation is ready for those services. Future routes wrap domain values in the agreed JSON envelopes; adapters format the same values for their channel.

### Example: creating a farmer listing

**Request:** `POST /api/v1/listings`

```json
{
  "cropId": "maize",
  "countyId": "kisumu",
  "quantityKg": 50,
  "sourceChannel": "ussd"
}
```

**Success response (201; IDs are examples):**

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

### Example: finding buyer requests

**Request:** `GET /api/v1/buyer-requests?cropId=maize&countyId=kisumu&quantityKg=50`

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

**Error behavior:** Follow the exact envelopes in contract section 5: `400` / `VALIDATION_ERROR` for invalid or unknown IDs/quantity/fields, `400` / `INVALID_JSON` for malformed JSON, `404` / `NOT_FOUND` for an unknown API route, and `500` / `INTERNAL_ERROR` for unexpected failures. Include field details only for validation failures; do not leak credentials, SQL, personal data, or stack traces. A valid search with zero matches returns `200` and `{ "requests": [], "dataMode": "demo" }`. These API error handlers remain unimplemented.

### Integration rule

- [x] Agree on JSON shapes and field naming — team approval recorded November 16, 2026 in [API_CONTRACT.md](API_CONTRACT.md#10-team-approval-and-remaining-implementation-decisions).
- [x] Put domain TypeScript types/validation into shared modules — `src/domain/types.ts`, `src/domain/catalog.ts`, and `src/domain/validation.ts`; catalog/validation unit tests, typecheck, and build pass.
- [ ] Add at least one contract test using the same fixture through both channels.
- [ ] Announce any API/schema change to Samuel and Fiifi **before merging**.

---

## 7. Approved end-to-end user flows — unimplemented

Both channels collect **crop → county → quantity → buyer results**. Start at crop selection; no separate welcome/action menu or price-search branch is required. After valid input, create one listing for the task and search with the same crop/county/quantity. Listing POST has no idempotency key; channel retries must reuse recorded outcomes rather than create another listing.

### USSD (Samuel leads, Wellington helps)

The approved cumulative-text path matches contract section 8:

```text
text = ""                -> CON SokoLink SYNTHETIC DEMO\nCrop:\n1. Dry maize
text = "1"               -> CON County:\n1. Kisumu County
text = "1*1"             -> CON Quantity in kg (whole number, 1-10000)?
text = "1*1*50"          -> END SYNTHETIC DEMO: buyer-demo-001, min 25 kg. Not a real buyer.
```

The Africa's Talking `text` parameter is a cumulative, `*`-separated path. Validate every step. Invalid input ends with a short explanation and request to restart; redial starts a new task. A valid zero-match flow ends with `END SYNTHETIC DEMO: No matching buyer requests for this quantity.` Unexpected failures end with a generic try-again message. The tiny fixture returns the complete buyer array; no pagination is required. If prices are included, show the labeled synthetic price after the result.

- [ ] Crop, county, and quantity prompts with valid navigation
- [ ] Crop/county/quantity validation
- [ ] Shared matching service invoked
- [ ] Correct `CON`/`END` and `text/plain` response
- [ ] Invalid input, zero results, and errors
- [ ] Unit tests for cumulative `text` and simulator screenshots

### WhatsApp (Fiifi leads, Wellington helps)

Approved conversation sequence:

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

Keep crop/county selections between messages. Invalid input repeats the current prompt. `reset` or `start` clears the task; a greeting after completion starts again. After 15 minutes of inactivity, explain expiry and restart at crop selection. Valid searches with no buyers use the same zero-match meaning as USSD. Parse text events safely and ignore unrelated status callbacks. Call the same `createListing()` and `findBuyerRequests()` services as USSD.

**Shared retry requirement:** track processed WhatsApp message IDs and completed USSD session IDs so duplicates do not advance a step or create another listing. Reuse prior outcomes and retain the listing ID if matching fails after creation. Storage technology, deduplication retention, and behavior after restart remain undecided; do not claim durable exactly-once processing. Keep transport identifiers out of public models/evidence and avoid raw-phone logging.

- [ ] Meta webhook verification
- [ ] POST signature verification and fast acknowledgment
- [ ] Outbound text-message request through Cloud API
- [ ] Conversation state, 15-minute inactivity expiry, and reset/start commands
- [ ] Invalid input, zero results, duplicate message handling
- [ ] Automated flow tests with a mocked Meta client
- [ ] Test-number screenshots if accessible

### Shared parity check

For `maize + kisumu + 50 kg`, **both channels** must return `buyer-demo-001` and a **SYNTHETIC DEMO — not a real buyer** warning. At 25 kg the buyer still matches; at 10 kg the valid search returns no matches. Listing IDs, timestamps, and `sourceChannel` can differ. These are expected outcomes awaiting implementation and testing, not recorded results.

---

## 8. Implementation order and task checklist

### Phase A — unblock the team first (highest priority)

- [x] **A1 — All:** Confirm one crop, county, core task, units, and demo/data disclaimers. **Completed design decision:** team approved [API_CONTRACT.md](API_CONTRACT.md) November 16, 2026. **Dependency:** none.
- [x] **A2 — Wellington + Samuel:** Agree on entity fields, endpoint paths, matching rule, error shapes. **Completed design decision:** team approved [API_CONTRACT.md](API_CONTRACT.md) November 16, 2026. **Dependency:** A1.
- [ ] **A3 — Wellington:** Publish baseline repo, dependencies, `.env.example`, and `/health`, with reproducible setup evidence. **Dependency:** none. **Partial:** foundation and historical local checks exist; base PR/teammate reproduction evidence remains unconfirmed here.
- [ ] **A4 — Wellington + Fiifi:** Choose persistence, then create the required initialization, synthetic seed records, data access, and domain types. A SQL schema is conditional on the storage choice. **Partial:** shared model definitions, canonical catalog, and domain validators are implemented and verified; persistence, initialization, buyer/price seeds, and data access remain unimplemented. **Dependency:** A1–A2.
- [ ] **A5 — Wellington:** Implement matching service and API/contract tests. **Dependency:** A4.

### Phase B — build independently against the locked contract

- [ ] **B1 — Samuel (+ Wellington review):** USSD menu flow and callback, initially with fixture/mocked service. **Dependency:** A2; does *not* require A5 to be finished.
- [ ] **B2 — Fiifi (+ Wellington review):** WhatsApp state machine and mocked Meta client, initially with fixture/mocked service. **Dependency:** A2; does *not* require live Meta setup.
- [ ] **B3 — Wellington + Fiifi (optional):** If prices are included, add the approved `synthetic_demo` fixture and labels. KAMIS assessment is future work; real observations require a later contract extension. **Dependency:** A2; buyer search does not depend on this task.
- [ ] **B4 — Amy + Samuel:** Draft moderated test tasks, consent/recruitment status, outcome sheet, evidence labels. **Dependency:** agreed user flow, not live channels.

### Phase C — connect and verify

- [ ] **C1 — Wellington + Samuel:** Replace mocked USSD data with shared service; run callback and simulator tests. **Dependency:** A5 + B1.
- [ ] **C2 — Wellington + Fiifi:** Replace mocked WhatsApp data with shared service; run test webhook/send flow, if credentials permit. **Dependency:** A5 + B2.
- [ ] **C3 — Wellington:** Run parity tests, zero-match tests, invalid input tests; check privacy/data labels. **Dependency:** C1 and/or C2.
- [ ] **C4 — Samuel + Amy:** Run permitted moderated tests and clearly separate simulator, proxy, and real-farmer observations. **Dependency:** runnable flow(s) + course guidance where participants are involved.

### Phase D — Monday, November 16: Milestone 4

- [ ] **D1 — Everyone:** Send Wellington verified status, links to PRs, screenshots, outcomes, blockers, next steps, and personal contribution summary.
- [ ] **D2 — Wellington:** Assemble five-page progress report; clearly distinguish complete/partial/not started.
- [ ] **D3 — Wellington + team:** Assemble 10-minute slides with one consistent story and screenshots, not invented metrics.
- [ ] **D4 — Everyone:** Fact-check report claims, confirm authorship/contributions, check PDF export and slide timing.
- [ ] **D5 — Wellington:** Submit via the actual class instructions after verifying required submission format and deadline.

> **Schedule realism:** Milestone 3 listed original technical targets of Oct 30–Nov 9 and evaluation by Nov 13; those dates have passed. This plan does **not** assume the work is complete. If the team is behind, finish the **shared contract + one demonstrable path + accurate progress evidence** first, and show remaining tasks on a revised timeline.

---

## 9. Testing: what counts as evidence

**Engineering tests** (repeatable; test data only):

- [x] `GET /health` returns 200 with `{"status":"ok"}` — automated check: `npm test` (`tests/health.test.ts`).
- [ ] Valid listing creates a structured record.
- [ ] `maize + kisumu + 50 kg` produces expected demo buyer IDs.
- [ ] Unknown crop/county IDs produce `400` validation errors, not empty matches. Domain `ValidationError` behavior is unit-tested; HTTP status/error mapping remains unimplemented.
- [ ] Valid catalog IDs with no qualifying buyers produce `200` and an empty `requests` array.
- [ ] The buyer minimum of 25 kg matches at 25 kg and fails to match at 10 kg.
- [x] Domain validators reject missing, zero, negative, fractional, nonnumeric, non-finite, or above-10,000 quantities; valid boundaries 1 and 10,000 are accepted — `tests/validation.test.ts`.
- [ ] USSD replies always start with `CON ` or `END ` and cover invalid navigation.
- [ ] WhatsApp webhook verification rejects the wrong token.
- [ ] WhatsApp POST rejects invalid signatures (when integrated) and deduplicates message IDs.
- [ ] Both adapters call the **same** service for matching.
- [ ] Synthetic buyer warnings appear; optional prices use synthetic labels, `observedAt: null`, `sourceUrl: null`, `currency: "KES"`, and `unit: "kg"`.

**Usability records** (Samuel + Amy): For each *permitted* session, record a pseudonymous test ID, actual channel/test type, task prompt, completion, time, errors, confusing menu steps, and perceived trust if asked. Distinguish: `sandbox_simulator`, `WhatsApp_test_number`, `proxy_tester`, or `farmer_participant` only when justified.

**Ethics:** Confirm course guidance before involving real participants; use approved consent language; avoid collecting or publishing farmer phone numbers or identifiable transcripts without proper permission. Do not imply that simulator use proves basic-handset usability, or that proxy feedback represents Kenyan farmers.

**Evidence manifest:** Every screenshot or metric in the report should note **date, channel, test environment, data provenance, tester type, and limitation**. Redact identifying information.

---

## 10. Milestone 4 deliverable blueprint (Wellington coordinates)

**Report target: five pages**, subject to the actual Milestone 4 assignment instructions (verify those separately; Milestone 3 identifies the length but not the detailed rubric).

| Section | Content | Source teammate |
| --- | --- | --- |
| 1. Context, narrowed scope, research question | Farmer problem, selected crop/region, study motivation; corrections to prior platform claims | Amy + Fiifi |
| 2. Implementation and architecture | Shared model, API, two adapters, diagram, what is implemented | Wellington + Samuel + Fiifi |
| 3. Research / early findings | Recruitment status, interviews or labeled secondary evidence, preliminary themes, uncertainty | Amy + Fiifi |
| 4. Prototype and evaluation progress | Screenshots, task tests, metrics if obtained, limitations of sandbox/proxies | Samuel + Amy + Fiifi |
| 5. Risks, revised timeline, contributions | Incomplete items, blockers, next tasks, accountability, links to evidence | Wellington collects from all |

**10-minute presentation outline (proposed):** 1 minute problem/scope → 2 minutes method/research → 3 minutes architecture + demo/screenshots → 2 minutes evaluation/evidence → 2 minutes limitations/next steps. Rehearse actual timing; don't state findings unsupported by data.

**Evidence request template for teammates:**

```text
Workstream / owner:
Completed (link to issue/PR/commit):
Working demo or screenshot (date/environment):
Test result (and whether simulated/proxy/farmer):
Data source (synthetic/observed, date):
Blocked on:
Next action + owner + date:
Contribution statement (1–2 factual sentences):
```

---

## 11. GitHub collaboration and review rules

- [ ] Create GitHub issues for `A1`–`D5`, assign owners, label deadlines and dependencies.
- [ ] Keep branches scoped to a feature: `feat/shared-api`, `feat/ussd-flow`, `feat/whatsapp-flow`, `docs/m4-progress`.
- [ ] Include in every PR: **what changed**, **how tested**, **screenshots/logs if relevant**, **schema/interface changes**, and **limitations**.
- [ ] Get at least one teammate's review before merging changes that affect shared types or endpoints.
- [ ] Avoid working directly on `main`; resolve interface changes together.
- [ ] Link merged PRs and reviewed artifacts in the weekly contribution log.

**Group coordination (from Milestone 3):** iMessage for day-to-day updates, GitHub issues for technical discussion, shared Google Docs for research decisions, and **two syncs weekly**. Flag deadline risks early and document scope/ownership changes. This plan should be updated when those decisions are made.

---

## 12. Risk register and fallback choices

| Risk | Early sign | Action | Lead |
| --- | --- | --- | --- |
| Scope keeps changing | Different crops/counties across branches | Freeze a single-crop demo dataset; log later changes | Amy + all |
| Teammates implement incompatible shapes | USSD/WhatsApp each hardcode their own buyers | Follow the approved contract, coordinate changes, and add a parity test before integration | Wellington + Samuel + Fiifi |
| WhatsApp test access/webhook setup delays | No webhook events or credentials | Unit-test with synthetic Meta payload; report real integration as pending | Fiifi + Wellington |
| USSD callback inaccessible | Sandbox cannot reach localhost | Use one stable HTTPS tunnel and verify URL/config | Samuel + Wellington |
| No documented KAMIS API | Only public portal is identifiable | Use labeled synthetic data; record KAMIS investigation | Wellington + Fiifi |
| No farmer recruitment | Fewer qualified participants than planned | Use labeled secondary-evidence fallback; no fake interviews | Amy + Fiifi |
| Time too short | Channels not both connected Monday | Demonstrate one end-to-end path; clearly show other mocked/blocked work | Wellington + all |
| Privacy/ethics concern | Live phone numbers/transcripts appear in logs | Redact and pause participant-facing testing pending guidance | Amy + all |

---

## 13. Status log (update at every sync)

| Date | Owner | Completed (link) | Blocked on | Next action / deadline |
| --- | --- | --- | --- | --- |
| 2026-11-15 | Team | *Planning document drafted; implementation status not yet verified* | Agree on scope/stack/contracts | Hold design sync and populate GitHub board |
| 2026-11-15 | Wellington | Local backend foundation: `src/app.ts`, `src/index.ts`, `src/routes/health.ts`; `npm test` (1 passed), `npm run typecheck`, `npm run build`, and compiled-server `/health` smoke check passed on Node 25.4.0 | Switch local runtime to documented Node 24 LTS; team contract decisions and publication/review pending | Review foundation; agree on the shared domain/API contract before database or adapter work |
| 2026-11-16 | Team / Wellington | Team approval of [API_CONTRACT.md](API_CONTRACT.md); contract and plan reconciled as documentation only | Persistence technology, session storage/retention/restart choices, optional price inclusion, and live test setup remain open | Implement approved shared services/API and fixture-based channel flows in subsequent work; collect verified M4 evidence |
| 2026-11-16 | Wellington | Shared models, canonical catalog, and domain validation in `src/domain/`; `npm test` (50 passed, including health), `npm run typecheck`, and `npm run build` passed on installed Node 25.4.0; no dependencies added | Persistence, listing/matching/price operations, business HTTP routes, and channel integrations remain unimplemented; project still targets Node 24 | Review shared models/validators; finish remaining A4 storage/fixture work before A5 matching/API implementation |

Historical entries retain the status and test environment recorded at the time. The contract-approval entry describes documentation only; the later shared-models entry records the new implementation and runtime checks.

### Definition of Done for an individual checklist item

Only tick a task if its **deliverable exists**, another teammate can **reproduce or inspect it**, the relevant **test/check** passes (or limitation is noted), and the reviewed artifact or issue/PR/evidence is linked. For design tasks A1/A2, the reviewed contract and approval date establish completion. Implementation tasks still require working code and relevant checks; contract approval alone does not complete them.

---

## References and source boundaries

**Project source (assignments, original timeline, roles, communication, and contribution plan):** `SokoLink_Milestone_3_Work_Plan.pdf`, pp. 1–3, supplied by the team.
**Approved specification:** [API_CONTRACT.md](API_CONTRACT.md), team approval received November 16, 2026. The configured Node.js 24/TypeScript/Express foundation, shared models, catalog, and domain input validation exist. Listing creation, buyer matching, price lookup, business HTTP routes, and channel flows remain unimplemented. SQLite, other persistence choices, and internal session/event schemas are not approved selections. Repository/testing conventions and M4 reporting guidance do not establish participant permission or provider access.

**Provider/technical references:**

1. Africa's Talking sandbox setup: <https://help.africastalking.com/en/articles/1170660-how-do-i-get-started-on-the-africa-s-talking-sandbox>
2. Africa's Talking Node.js USSD callback conventions: <https://africastalkingltd.gitbooks.io/mobile-communication-apis/content/node_js/programmer_level.html>
3. Meta WhatsApp Business Platform overview: <https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/>
4. Meta webhook verification and event signatures: <https://developers.facebook.com/docs/graph-api/webhooks/getting-started/>
5. WhatsApp Business policy (service window/templates): <https://whatsappbusiness.com/policy/>
6. KAMIS public market portal for feasibility assessment: <https://kamis.kilimo.go.ke/>

**Next action:** Choose the minimal persistence approach and implement **A4–A5** against the approved contract. Samuel and Fiifi can begin fixture-based adapters now that **A2** is complete. Continue collecting accurate Milestone 4 evidence; do not describe designed or simulated features as live integrations.
