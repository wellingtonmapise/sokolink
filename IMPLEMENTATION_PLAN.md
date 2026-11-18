# SokoLink — Implementation Design & Team Checklist

**INFO 4505/5505 · Fall 2026**
**Team:** Amy Oduor, Wellington Mapise, Samuel Tawiah, Fiifi Botchway
**Version:** 0.2 (implementation plan aligned with the approved API contract)
**Prepared:** November 15, 2026
**Updated:** November 17, 2026
**API contract approved:** November 16, 2026 — [API_CONTRACT.md](API_CONTRACT.md)
**Milestone 4 checkpoint:** Monday, November 16, 2026 — progress report and presentation

> **How to use this file:** Track work and link its reviewed artifact or issue/PR next to each checkbox. Checked design tasks record approval; they do not imply runtime implementation. [API_CONTRACT.md](API_CONTRACT.md) is the source for API shapes and behavior. Keep this plan current when scope, ownership, or deadlines change.

**Verified repository state:** Normal startup connects REST, USSD, and WhatsApp to one SQLite-backed `SharedServices` instance. The suite passes 133 tests on Node 24.22.3, including complete file-backed 50/25/10 kg journeys, per-step database assertions, concurrent duplicate deliveries, write/search failure recovery, independent users, resets/expiry, and fresh conversation state after reconstruction. Records created through all three interfaces survive an independent Node process restart; existing request-draining/shutdown tests still pass. Catalog and synthetic matching behavior, runtime source, and the approved API contract are unchanged by this testing work. Market prices, live provider connectivity, participant evidence, and persistent session/deduplication state remain unimplemented or unverified.

---

## 0. The short version — read this first

**Goal:** Prototype **one realistic farmer-to-buyer search task** for Kenyan smallholder farmers, accessible through (1) basic-phone **USSD** and (2) **WhatsApp**. Both channels will use **one shared backend and the same explicitly synthetic demo data**. The approved scenario is dry maize in Kisumu County, with English prompts and whole kilograms. The project also investigates access, usability, trust, and what low-bandwidth technology can and cannot solve.

**Critical path:** The approved contract, required REST API, channel adapters, SQLite listing persistence, and local end-to-end coverage are implemented. Next: review the new test evidence, agree on remaining retention/backup/session lifecycle decisions, verify provider setup, and capture accurately labeled milestone evidence. Market prices remain optional.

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
| Listing persistence technology | SQLite via `better-sqlite3`; only approved listing fields are stored | **Selected for implementation** — Wellington's November 17 request; session persistence remains deferred |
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

**Architecture status:** `/health`, the three required REST routes, and both channel webhook routes are registered. Normal startup injects the same SQLite-backed service into the API router and both adapters. Listings persist; buyers remain synthetic code fixtures and session maps remain in memory. Optional prices remain planned.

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
                     SQLite farmer_listings
                    sessions remain in memory
```

**Rule:** Channel code must not implement its own matching logic or maintain a separate list of buyers. Both channel adapters call the same service. This is what makes a USSD-versus-WhatsApp comparison meaningful.

**Existing stack:** Node.js 24 is the configured target in `.nvmrc` and `package.json`; checks pass on Node 24.22.3. TypeScript uses ES modules/NodeNext resolution. Express and dotenv support the server; Node's test runner, Supertest, and `tsx` cover domain, service, channel, HTTP, and SQLite behavior. `better-sqlite3` 13.2.0 and its development-only TypeScript types are installed. `SharedServices` remains unchanged. SQLite writes use a storage callback in the existing synthetic service, so validation, generated IDs/timestamps, catalog retrieval, and matching have one implementation.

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
│   ├── server.ts                   # SQLite-backed startup and shutdown lifecycle
│   ├── domain/
│   │   ├── types.ts                # Approved shared model definitions
│   │   ├── catalog.ts              # Canonical catalog and getCatalog()
│   │   └── validation.ts           # Shared validators and ValidationError
│   ├── routes/
│   │   ├── health.ts              # GET /health
│   │   └── api/                   # Catalog, listings, buyer search, JSON errors
│   ├── db/database.ts              # Open database and initialize listing schema
│   ├── services/
│   │   ├── types.ts                # Canonical SharedServices interface
│   │   ├── synthetic-demo.ts       # Shared demo logic; optional listing writer
│   │   └── sqlite.ts               # Prepared SQLite insert using shared logic
│   └── channels/
│       ├── ussd/                   # flow.ts and webhook.ts
│       └── whatsapp/               # flow.ts, webhook.ts, and client.ts
└── tests/
    ├── api.test.ts
    ├── app-integration.test.ts
    ├── catalog.test.ts
    ├── health.test.ts
    ├── sqlite.test.ts
    ├── synthetic-demo.test.ts
    ├── ussd.test.ts
    ├── validation.test.ts
    ├── whatsapp.test.ts
    └── helpers/integration.ts      # File databases, signed callbacks, queued mock replies
```

**Planned additions:** Listing retention/backup and future schema-upgrade policy, optional synthetic price fixtures/lookup, and redacted provider/human evaluation evidence. The deterministic buyer fixture remains in `synthetic-demo.ts`; it is not a persisted or verified buyer record. No buyer/price seed command or session store has been added.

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

The repository contains the foundation, required REST API, SQLite listing persistence, and local shared-channel integration; use the checked-in configuration and lockfile. [README.md](README.md) documents database setup/configuration, inspection/reset commands, startup, API examples, and synthetic callbacks. Live-provider verification remains planned.

- [x] Configure TypeScript for a Node.js server: ES modules, NodeNext resolution, and `.js` import specifiers (`tsconfig.json`, `tsconfig.build.json`).
- [x] Add `dev`, `build`, `start`, `typecheck`, and `test` scripts to `package.json`; tests use Node's built-in test runner with Supertest.
- [ ] If buyers/prices are later persisted, agree on and implement their seed workflow. No `db:seed` command is required for the current code-based buyer fixture.
- [x] Create `GET /health` that returns `{"status":"ok"}` (`src/routes/health.ts`, `tests/health.test.ts`).
- [x] Select SQLite and initialize the listing schema automatically and idempotently — `src/db/database.ts`, `src/services/sqlite.ts`, and `tests/sqlite.test.ts`. Buyer fixtures remain deterministic code data.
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

> `npm run dev`, `npm test`, `npm run typecheck`, and `npm run build` are available. Normal startup supplies one SQLite-backed service to REST and both adapters. Database setup runs automatically; no seed command is needed for current synthetic buyers.

### Current and future environment configuration

The existing `.env.example` contains the port, database path, and empty Meta credential placeholders:

```dotenv
PORT=3000
DATABASE_PATH=./data/sokolink.db
META_VERIFY_TOKEN=
META_APP_SECRET=
META_ACCESS_TOKEN=
META_PHONE_NUMBER_ID=
META_API_VERSION=
```

The Meta values are required for real test-number integration, not automated tests. The following additional server/tunnel keys remain planning examples, not implemented configuration:

```dotenv
NODE_ENV=development
DATA_MODE=demo
PUBLIC_BASE_URL=https://your-tunnel-host.example

# Africa's Talking USSD uses an inbound callback in the first phase.
# Add Africa's Talking credentials only if using other APIs that require them.
```

`DATABASE_PATH` defaults to `./data/sokolink.db`, relative to the working directory; missing parent directories are created. An explicit `:memory:` path provides isolated temporary storage. The strict `farmer_listings` table contains only `id`, `cropId`, `countyId`, `quantityKg`, `sourceChannel`, and `createdAt`, with required fields, primary-key/catalog/channel/quantity constraints, and a `createdAt` index. Initialization uses a transaction and `IF NOT EXISTS`; it does not migrate an incompatible existing schema. File connections use WAL and full synchronization. Runtime shutdown closes the HTTP server before its database; tests own and close their isolated connections. Existing `.gitignore` patterns cover database, WAL, and SHM files. See README for inspection and reset commands. The API remains demo-only: persisted listings do not make synthetic buyers real or session state durable.

**Security:** `.env.example` is safe to commit because it holds placeholders; `.env` is not. Disable/test-restrict diagnostic endpoints when publishing a public tunnel.

### Africa's Talking sandbox (Samuel + Wellington)

- [ ] Create/access an Africa's Talking account and open its **Sandbox**.
- [ ] Create a **USSD channel/service code** in the sandbox.
- [x] Implement `POST /webhooks/ussd` accepting form-encoded `sessionId`, `serviceCode`, `phoneNumber`, `text` — verified locally by `tests/ussd.test.ts` and `tests/app-integration.test.ts`; provider setup remains unverified.
- [ ] Run the local server, then expose it via HTTPS, e.g. `ngrok http 3000`.
- [ ] Set callback to `https://<your-tunnel>/webhooks/ussd` in the sandbox dashboard.
- [ ] Use the **sandbox simulator** to test; do not describe sandbox testing as use on a physical basic handset.
- [x] Return **plain text** starting with `CON ` to continue the menu and `END ` to terminate — callback tests pass.
- [ ] Keep each response brief enough for a small phone display; handle unsupported input.

**Available local synthetic callback, after normal startup:**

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
- [x] Implement `GET /webhooks/whatsapp` to check `hub.mode`/`hub.verify_token` and echo `hub.challenge` when valid — local verification tests pass.
- [x] Implement `POST /webhooks/whatsapp` with raw-body signature verification, fast acknowledgment, and deduplicated conversation/listing updates — signed/tampered request tests and retry tests pass locally; live Meta integration remains unverified.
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

These validators accept domain objects with numeric quantities and return typed values or throw `ValidationError` with `code: "VALIDATION_ERROR"`, message `Request validation failed.`, and field details. Both adapters parse quantity text before calling the shared service. The REST buyer-search route performs the contract's digit-only query conversion and all API routes map errors to JSON; numeric strings remain invalid in listing JSON and at the domain boundary.

| Entity | Required fields | Important notes |
| --- | --- | --- |
| `FarmerListing` | `id`, `cropId`, `countyId`, `quantityKg`, `createdAt`, `sourceChannel` | Prototype listing created from the farmer's task; no public phone stored |
| `BuyerRequest` | `id`, `cropId`, `countyId`, `minQuantityKg`, `displayName`, `status`, `sourceType` | Status `active` or `inactive`; source only `synthetic_demo`; no real contacts or verification claims |
| `MarketPrice` | `id`, `cropId`, `countyId`, `marketName`, `pricePerKgKes`, `priceType`, `currency`, `unit`, `observedAt`, `sourceType`, `sourceUrl` | Optional feature; source only `synthetic_demo`; `currency: "KES"`, `unit: "kg"`, `observedAt: null`, `sourceUrl: null` |
| Crop/county catalog | `crops` and `counties`, each containing `{ id, label }` entries | Arrays sorted by ID; currently one crop and one county |

**Internal storage candidates, not approved API models:** conversation sessions may need an ID, channel, state, collected inputs, and update time; anonymous test events may need an ID, channel, step, timestamp, and pseudonymous session ID. Their schemas and storage remain undecided. The approved WhatsApp inactivity expiry is 15 minutes; message-ID retention and restart behavior still need implementation decisions. Keep raw phone numbers and participant identities out of public records and evidence.

**Matching rule v1:** Validate input, then return active buyer requests with the same crop, exact county, and `input.quantityKg >= buyer.minQuantityKg`. Sort all results by ID ascending using ASCII string order. Searches are read-only and do not require a listing ID. A valid search with no qualifying requests returns an empty array. **County match is not actual travel distance**; never call it verified "nearby" matching. Prices do not affect matching.

**Verified ordering:** The existing matcher now uses deterministic ASCII ordering for buyer IDs. `tests/synthetic-demo.test.ts` checks mixed-case/numbered IDs through the service using optional synthetic fixtures and confirms inactive/insufficient-quantity requests remain excluded. The default fixture, eligibility rules, validation, generated IDs, and timestamps are unchanged.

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

## 6. Approved API contract v1 — required REST routes implemented

**Source:** [API_CONTRACT.md](API_CONTRACT.md), approved November 16, 2026. The three required REST `/api/v1` routes and their JSON envelopes are implemented and HTTP-tested in `tests/api.test.ts`; optional market prices remain unimplemented. `/health` and channel webhooks exist: USSD returns plain text, while WhatsApp uses signed Meta payloads and a separately configured sender. Buyer results remain synthetic; listings are persisted, while channel state remains process-local.

| Method + path | Input | Output | Owner |
| --- | --- | --- | --- |
| `GET /health` | none | `{ "status": "ok" }` — **implemented** | Wellington |
| `GET /api/v1/catalog` | none | `200`, `{ crops: [...], counties: [...], dataMode: "demo" }` — implemented/tested locally | Wellington + Samuel |
| `POST /api/v1/listings` | `{ cropId, countyId, quantityKg, sourceChannel }` | `201`, `{ listing: { id, ... }, dataMode: "demo" }` — implemented/tested locally | Wellington + Fiifi |
| `GET /api/v1/buyer-requests?cropId=...&countyId=...&quantityKg=...` | validated query | `200`, `{ requests: [...], dataMode: "demo" }` — implemented/tested locally | Wellington + Fiifi |
| `GET /api/v1/market-prices?cropId=...&countyId=...` | validated query | `200`, `{ prices: [...], dataMode: "demo" }` — optional, unimplemented | Wellington + Fiifi |
| `POST /webhooks/ussd` | form-encoded AT callback | `CON ...` or `END ...` — implemented/tested locally | Samuel + Wellington |
| `GET /webhooks/whatsapp` | Meta verification query | challenge or 403; 503 if unconfigured — implemented/tested locally | Fiifi + Wellington |
| `POST /webhooks/whatsapp` | Meta event | verified acknowledgment and separate send — implemented/tested locally with simulated sender | Fiifi + Wellington |

**Important architectural choice:** The adapters should call **shared service functions directly** in the same Node process. The `/api/v1` endpoints simply expose those services for tests/diagnostics. Do **not** make a USSD handler call its own server over HTTP; that adds failure points for no benefit.

The unchanged `SharedServices` interface in [src/services/types.ts](src/services/types.ts) contains `getCatalog()`, `createListing(input)`, and `findBuyerRequests(input)`, using approved domain types. Normal `src/index.ts` and `scripts/ussd-demo.ts` call `startServer()`, which opens SQLite and injects one `createSqliteService()` instance through `createApp({ services })` into the API router and both flows. The SQLite implementation supplies a prepared-insert callback to `createSyntheticDemoService()`; matching and validation remain shared. Importing `app.ts` opens no database; `createApp()` retains an in-memory default for isolated tests. Direct database callers own cleanup. `getMarketPrices()` remains unimplemented. API JSON parsing is still scoped to listing POSTs, preserving WhatsApp raw-body signature checking.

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

**Error behavior:** Implemented and HTTP-tested against contract section 5: `400` / `VALIDATION_ERROR` for invalid or unknown IDs/quantity/fields, `400` / `INVALID_JSON` for malformed JSON, `404` / `NOT_FOUND` for an unknown API route, and `500` / `INTERNAL_ERROR` for unexpected failures. Field details appear only for validation failures; credentials, SQL, personal data, and stack traces are not exposed. A valid search with zero matches returns `200` and `{ "requests": [], "dataMode": "demo" }`.

### Integration rule

- [x] Agree on JSON shapes and field naming — team approval recorded November 16, 2026 in [API_CONTRACT.md](API_CONTRACT.md#10-team-approval-and-remaining-implementation-decisions).
- [x] Put domain TypeScript types/validation into shared modules — `src/domain/types.ts`, `src/domain/catalog.ts`, and `src/domain/validation.ts`; catalog/validation unit tests, typecheck, and build pass.
- [x] Add shared-fixture parity and HTTP integration tests through both channels — `tests/synthetic-demo.test.ts` and `tests/app-integration.test.ts`; 50 kg matches, 25 kg matches, and 10 kg returns no buyers on both channels.
- [x] Use one canonical service interface and inject the same service instance into both adapters during normal startup — Node 24.22.3 typecheck, build, and integration tests pass.
- [x] Expose the same service instance through the three required REST routes, with approved validation, success/error envelopes, and REST/channel parity checks — `src/routes/api/`, `tests/api.test.ts`, and `tests/app-integration.test.ts`.
- [ ] Announce any API/schema change to Samuel and Fiifi **before merging**.

---

## 7. Approved user flows — implemented locally; live providers unverified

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

- [x] Crop, county, and quantity prompts with valid navigation — local callback tests
- [x] Crop/county/quantity validation — local callback tests
- [x] Shared matching service invoked — application integration tests
- [x] Correct `CON`/`END` and `text/plain` response — local callback tests
- [x] Invalid input, zero results, errors, and retry behavior — local tests
- [x] Unit tests for cumulative `text` — `tests/ussd.test.ts`
- [ ] Africa's Talking simulator verification and redacted screenshots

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

**Shared retry requirement:** track processed WhatsApp message IDs and completed USSD session IDs so duplicates do not advance a step or create another listing. Reuse prior outcomes and retain the listing ID if matching fails after creation. Session storage and deduplication retention remain future decisions; current process-local retry protection is lost on restart even though listing rows persist. Do not claim durable exactly-once processing. Keep transport identifiers out of public models/evidence and avoid raw-phone logging.

- [x] Meta verification challenge handling — local HTTP tests; dashboard setup still unverified
- [x] POST signature verification and fast acknowledgment — local signed/tampered HTTP tests
- [ ] Outbound text-message request through Cloud API
- [x] Conversation state, logical 15-minute inactivity expiry, and reset/start commands — existing flow implementation and tests; abandoned-session cleanup remains a limitation
- [x] Invalid input, zero results, duplicate message handling — existing flow tests and shared application integration tests
- [x] Automated flow and webhook tests with simulated outbound delivery
- [ ] Test-number screenshots if accessible

### Shared parity check

Local application integration tests verify `buyer-demo-001` and synthetic warnings for `maize + kisumu + 50 kg` through both callbacks. Both channels also match at 25 kg and return no buyers at 10 kg. Listing creation preserves the correct channel, generates unique IDs/timestamps, and retries do not create duplicate listings within the existing in-memory session behavior. These are automated synthetic engineering checks, not provider or participant results.

---

## 8. Implementation order and task checklist

### Phase A — unblock the team first (highest priority)

- [x] **A1 — All:** Confirm one crop, county, core task, units, and demo/data disclaimers. **Completed design decision:** team approved [API_CONTRACT.md](API_CONTRACT.md) November 16, 2026. **Dependency:** none.
- [x] **A2 — Wellington + Samuel:** Agree on entity fields, endpoint paths, matching rule, error shapes. **Completed design decision:** team approved [API_CONTRACT.md](API_CONTRACT.md) November 16, 2026. **Dependency:** A1.
- [ ] **A3 — Wellington:** Publish baseline repo, dependencies, `.env.example`, and `/health`, with reproducible setup evidence. **Dependency:** none. **Partial:** foundation and historical local checks exist; base PR/teammate reproduction evidence remains unconfirmed here.
- [ ] **A4 — Wellington + Fiifi:** Persistence/data setup. **Completed subset:** SQLite selection, transactional/idempotent listing schema initialization, prepared inserts, generated IDs/timestamps, connection lifecycle, and restart/error tests; shared models/catalog/validation and deterministic buyer code fixtures remain in place. **Deferred broader work:** buyer/price seed storage and optional price data; session persistence is outside this change. No separate seed command or migration framework was introduced. **Dependency:** A1–A2.
- [x] **A5 — Wellington:** Implement matching service and API/contract tests. The existing synthetic service, ASCII ordering, three required REST routes, and service/channel/HTTP integration tests pass on Node 24.22.3 — `src/routes/api/`, `tests/api.test.ts`, `tests/app-integration.test.ts`, and `tests/synthetic-demo.test.ts`. **Dependency:** A4 model/fixture subset; SQLite farmer-listing persistence is implemented. Session/deduplication persistence, backups, schema migrations, and optional buyer/price seed storage remain deferred; they are not completed by listing persistence.

### Phase B — build independently against the locked contract

- [x] **B1 — Samuel (+ Wellington review):** USSD menu flow and callback implemented, now using the canonical shared service; local tests pass. **Dependency:** A2; provider setup remains separate.
- [x] **B2 — Fiifi (+ Wellington review):** WhatsApp state machine, transport, and mocked-client tests implemented, now using the canonical shared service. **Dependency:** A2; live Meta setup remains separate.
- [ ] **B3 — Wellington + Fiifi (optional):** If prices are included, add the approved `synthetic_demo` fixture and labels. KAMIS assessment is future work; real observations require a later contract extension. **Dependency:** A2; buyer search does not depend on this task.
- [ ] **B4 — Amy + Samuel:** Draft moderated test tasks, consent/recruitment status, outcome sheet, evidence labels. **Dependency:** agreed user flow, not live channels.

### Phase C — connect and verify

- [ ] **C1 — Wellington + Samuel:** Connect USSD and verify callback/simulator behavior. **Partial:** shared service is wired during normal startup and callback tests pass; provider simulator verification remains open. **Dependency:** A5 + B1.
- [ ] **C2 — Wellington + Fiifi:** Connect WhatsApp and verify webhook/send behavior. **Partial:** shared service, signed local webhooks, and simulated sends pass; live test-number delivery remains open. **Dependency:** A5 + B2.
- [x] **C3 — Wellington:** Complete REST/USSD/WhatsApp journeys at 50, 25, and 10 kg pass against isolated file databases, including matching parity, invalid/incomplete input, synthetic labels, concurrent duplicates, write/search recovery, reset/expiry, and reconstruction. All three interfaces' records survive an independent process restart — `tests/app-integration.test.ts`, `tests/sqlite.test.ts`, and shared test helpers. **Dependency:** local C1/C2 wiring; no live-provider or human-evaluation claim.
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
- [x] Valid listing creates a structured record with generated ID/timestamp in memory or SQLite — `tests/synthetic-demo.test.ts`, `tests/sqlite.test.ts`, `tests/app-integration.test.ts`.
- [x] SQLite schema initialization is repeatable; constraints reject invalid rows, listings survive connection/application/process restarts, and database errors use generic HTTP failures — `tests/sqlite.test.ts`.
- [x] REST, USSD, and WhatsApp share one injected SQLite-backed service; tests inspect the three persisted listing rows and preserve retry/deduplication assertions — `tests/app-integration.test.ts`.
- [x] Complete 50/25/10 kg journeys use a shared file-backed service and verify canonical labels, IDs/timestamps, matching/zero-match parity, and rows before completion, after invalid input, after creation, and after duplicates — `tests/app-integration.test.ts`.
- [x] Concurrent USSD callbacks and signed WhatsApp message-ID duplicates create one row and perform one search; a failed search after commit reuses the stored listing ID when retried — `tests/app-integration.test.ts`.
- [x] Actual SQLite write failures return safe errors and recover without duplicate channel listings; interrupted/reset tasks, independent users, WhatsApp inactivity expiry, and fixed USSD cache expiry are checked against SQLite — `tests/app-integration.test.ts`.
- [x] Application reconstruction clears conversation/cache state while preserving rows, and a separate Node process reads unchanged records originally created through REST, USSD, and signed WhatsApp callbacks — `tests/app-integration.test.ts`, `tests/sqlite.test.ts`.
- [x] A shared queued mock sender supports concurrent recipients and bounded reply waits; tests distinguish WhatsApp HTTP acknowledgment from completed processing. Temporary file connections are closed and files removed — `tests/helpers/integration.ts`.
- [x] `maize + kisumu + 50 kg` produces `buyer-demo-001` through both local channel routes.
- [x] Unknown crop/county IDs produce `400` validation errors, not empty matches — `tests/api.test.ts` verifies HTTP status and structured field details.
- [x] Valid catalog IDs with no qualifying buyers produce `200` and an empty `requests` array — `tests/api.test.ts` and REST/channel parity checks in `tests/app-integration.test.ts`.
- [x] HTTP listing/search validation rejects missing/extra fields, client-generated IDs/timestamps, invalid types, repeated queries, and malformed quantities; malformed JSON, unknown routes, and unexpected failures use the approved error envelopes — `tests/api.test.ts`.
- [x] The buyer minimum matches at 25 kg and produces no buyers at 10 kg through both channels.
- [x] Domain validators reject missing, zero, negative, fractional, nonnumeric, non-finite, or above-10,000 quantities; valid boundaries 1 and 10,000 are accepted — `tests/validation.test.ts`.
- [x] USSD local callback tests verify `CON ` / `END `, invalid navigation, and retries.
- [x] WhatsApp local verification rejects the wrong token.
- [x] WhatsApp local POST tests reject invalid/tampered signatures; repeated message IDs do not duplicate listing/search operations.
- [x] REST and both adapters call the **same** injected service instance for catalog, listings, and matching; default application wiring is also exercised — `tests/app-integration.test.ts`.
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
| 2026-11-16 | Wellington, integrating Samuel/Fiifi's merged implementations | Canonical `SharedServices`, shared synthetic backend during normal startup, and removal of channel-specific service type workarounds. Node 24.22.3: `npm test` (66 passed), `npm run typecheck`, `npm run build`, and `git diff --check` pass | REST API, persistence/seed workflow, optional prices, live providers, and existing session/delivery/comparator limitations remain open | Review integration; implement REST contract in subsequent work and collect accurately labeled M4 evidence |
| 2026-11-16 | Wellington | Review follow-ups: ASCII buyer sorting with multi-record regression; corrected USSD cache documentation and expiry regression. USSD runtime behavior is unchanged: cached replies do not refresh retention. Node 24.22.3: `npm test` (68 passed), typecheck, build, and diff whitespace checks pass | Previously documented session/delivery and live-provider limitations remain; no contract or architecture change | Review the two focused fixes |
| 2026-11-16 | Wellington | Required REST catalog/listing/buyer-request routes reuse the shared service and validators; HTTP errors and REST/channel parity are tested. Node 24.22.3: `npm test` (88 passed), `npm run typecheck`, `npm run build`, and `git diff --check` pass; no dependencies or contract changes | In-memory data only; persistence, optional prices, live providers, and human evaluation remain open | Review `feat/api-routes`; coordinate provider verification and remaining lifecycle decisions |
| 2026-11-17 | Wellington | SQLite listing persistence using `better-sqlite3`, automatic schema/configuration, prepared writes through existing shared logic, and startup/shutdown lifecycle. Node 24.22.3: `npm test` (114 passed), `npm run typecheck`, `npm run build`, and `git diff --check` pass, including separate-process restart and SIGTERM checks | Sessions/deduplication remain in memory; buyers remain synthetic code fixtures; prices, backup/retention/schema-upgrade policy, and live-provider verification remain open | Review `feat/sqlite-persistence`; coordinate remaining lifecycle choices and accurately labeled M4 evidence |
| 2026-11-17 | Wellington | File-backed end-to-end coverage and shared queued WhatsApp test harness: 17 new cases, 133 total passing on Node 24.22.3. Full journeys, concurrency/retry recovery, per-step SQL assertions, reset/expiry, reconstruction, and cross-channel records surviving a new process are verified. Typecheck, build, and whitespace checks pass; no runtime/contract/dependency changes or runtime defects discovered | Live provider delivery, participant evaluation, durable sessions/deduplication, backups, migrations, and optional prices remain outside this test milestone | Review `feat/end-to-end-testing`; then coordinate provider verification and clearly labeled milestone evidence |

Historical entries retain the status and test environment recorded at the time. The latest integration entry records Node 24 checks; earlier Node 25 results are historical, not the current verification baseline.

### Definition of Done for an individual checklist item

Only tick a task if its **deliverable exists**, another teammate can **reproduce or inspect it**, the relevant **test/check** passes (or limitation is noted), and the reviewed artifact or issue/PR/evidence is linked. For design tasks A1/A2, the reviewed contract and approval date establish completion. Implementation tasks still require working code and relevant checks; contract approval alone does not complete them.

---

## References and source boundaries

**Project source (assignments, original timeline, roles, communication, and contribution plan):** `SokoLink_Milestone_3_Work_Plan.pdf`, pp. 1–3, supplied by the team.
**Approved specification:** [API_CONTRACT.md](API_CONTRACT.md), team approval received November 16, 2026; unchanged by this work. The Node.js 24/TypeScript/Express app, canonical models/services, required REST routes, SQLite listing persistence, and local channel integration are implemented/tested. Wellington's November 17 implementation request selected SQLite for listings, superseding the contract's historical storage-choice deferral without altering its models or wire behavior. Buyers remain synthetic; optional price lookup, persistent session/event schemas, and live-provider verification remain open. Engineering tests do not establish participant permission, real demand, or provider access.

**Provider/technical references:**

1. Africa's Talking sandbox setup: <https://help.africastalking.com/en/articles/1170660-how-do-i-get-started-on-the-africa-s-talking-sandbox>
2. Africa's Talking Node.js USSD callback conventions: <https://africastalkingltd.gitbooks.io/mobile-communication-apis/content/node_js/programmer_level.html>
3. Meta WhatsApp Business Platform overview: <https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/>
4. Meta webhook verification and event signatures: <https://developers.facebook.com/docs/graph-api/webhooks/getting-started/>
5. WhatsApp Business policy (service window/templates): <https://whatsappbusiness.com/policy/>
6. KAMIS public market portal for feasibility assessment: <https://kamis.kilimo.go.ke/>

**Next action:** Review the end-to-end test changes, agree on listing retention/backup and remaining session lifecycle choices, and continue provider setup and accurate milestone evidence collection. Optional prices remain separate; do not describe synthetic tests or mocked WhatsApp sends as live integrations or participant results.
