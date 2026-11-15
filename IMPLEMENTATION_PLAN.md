# SokoLink — Implementation Design & Team Checklist

**INFO 4505/5505 · Fall 2026**
**Team:** Amy Oduor, Wellington Mapise, Samuel Tawiah, Fiifi Botchway
**Version:** 0.1 (proposed technical plan; agree on decisions before coding)
**Prepared:** November 15, 2026
**Next team checkpoint:** Monday, November 16, 2026 — Milestone 4 progress report and presentation

> **How to use this file:** Commit it as `IMPLEMENTATION_PLAN.md` in the repository. Create a GitHub issue for each checklist work item and link the issue/PR next to its checkbox as it progresses. **All boxes start unchecked on purpose:** the document is a plan, not a claim that work has been completed. Update this file whenever the team agrees to change scope, endpoints, owners, or deadlines.

---

## 0. The short version — read this first

**Goal:** Prototype **one realistic farmer-to-buyer search task** for Kenyan smallholder farmers, accessible through (1) basic-phone **USSD** and (2) **WhatsApp**. Both channels must use **one shared backend and the same sample/verified data**. The project also investigates access, usability, trust, and what low-bandwidth technology can and cannot solve.

**Critical path:** Agree on one crop/region and data/API contract → seed demo buyer requests → implement matching service and basic endpoints → connect USSD and WhatsApp adapters → perform transparent, labeled tests → capture evidence for Milestone 4.

**We do not need to wait for interviews or a live KAMIS API before coding.** Build against obviously labeled synthetic/demo buyer requests and market prices. If interview findings later justify changing the flow, record that as a design iteration.

**What Monday's milestone is:** A **five-page progress report and 10-minute slides**, coordinated by Wellington, containing *verified* progress, early findings, screenshots, limitations, timeline, and contribution log. A fully deployed production system is **not** a prerequisite to accurately reporting progress. Do not claim integrations or user studies are complete if they are not.

### Definition of a minimally useful demo

- [ ] A tester can enter **crop, county/region, and quantity** in one channel.
- [ ] The backend returns buyer request(s) from a shared dataset matching that crop and county (and any defined quantity rule).
- [ ] The user sees a buyer-request summary and, if enabled, an **indicative market price with source/date/type**.
- [ ] The same task and matching results are demonstrable via **USSD simulator** and **WhatsApp test number** (if WhatsApp credentials/setup permit); otherwise clearly state which channel was simulated.
- [ ] Invalid input, zero matches, and failures have defined behavior.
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
| **Data model, API, user flows** | **Wellington + Samuel** | Locked contract (this document + example JSON) |
| **USSD prototype** | **Samuel + Wellington** | `/webhooks/ussd` flow, simulator evidence, navigation metrics |
| **WhatsApp prototype** | **Fiifi + Wellington** | `/webhooks/whatsapp` flow, test evidence, parity with USSD |
| **Backend, database, KAMIS assessment** | **Wellington + Fiifi** | Shared endpoints, seed storage, price provenance notes, unit/API tests |
| Evaluation | **Samuel + Amy** | Test protocol, outcome records, who tested (real farmer vs proxy vs simulator) |
| **Milestone 4 coordination** | **Wellington (all contribute)** | Integrated five-page report, 10-minute slide deck, contributions, evidence |
| Final iterations/analysis | **Fiifi coordinates (all contribute)** | Iteration log and final analysis, targeted by Dec 9 |

**Suggested code boundary to avoid duplicate effort:**

- **Wellington:** own `src/domain/`, `src/services/`, database schema + seed data, shared API contract and integration checks; coordinate M4.
- **Samuel:** own `src/channels/ussd/` and tests, with Wellington reviewing/integrating.
- **Fiifi:** own `src/channels/whatsapp/`, with Wellington helping wire the same domain service; jointly review backend/KAMIS.
- **Amy:** lead research synthesis, evidence integrity, recruiting/evaluation context and M4 findings sections; Samuel assists evaluation.

These **code boundaries are recommendations**, not already-agreed assignments. Confirm them in iMessage and record the decision in GitHub.

---

## 2. Decisions to lock before parallel coding

Do a 15-minute team sync first. Once agreed, update the **Decision** column below; do not quietly change it in an individual branch.

| Decision | Proposed starting choice | Decision / owner |
| --- | --- | --- |
| Initial crop | **Dry maize (demo choice)** | **TBD** — Amy + Fiifi confirm from scope research |
| Initial county/area | **Kisumu County (demo choice)** | **TBD** — Amy + Fiifi confirm; use one exact county value in seed data |
| Primary task | Farmer lists quantity/location and **searches matching buyer requests** | **TBD** — all |
| Unit for quantity | **kg** | **TBD** — all |
| Location matching | **Exact county match**, not distance/"nearby" | **TBD** — Wellington + Samuel |
| Technology | **Node.js + TypeScript + Express + SQLite** | **TBD** — team; use an existing stack instead if repo already exists |
| Data source for first demo | **Synthetic buyer requests and synthetic indicative prices, explicitly labeled** | **TBD** — Wellington + Fiifi |
| Language for first flow | **English**, with bilingual support later only if viable | **TBD** — all |
| API base | `/api/v1` | **TBD** — Wellington + Samuel |
| Primary test evidence | Simulator/test-number results, not farmers by implication | **TBD** — Samuel + Amy |

**Scope note:** The example crop/county above are **proposed engineering defaults, not research findings or a team decision**. Adjust the seed data and texts after the research group chooses a narrower scenario.

---

## 3. Architecture: one backend, two thin adapters

```text
 Africa's Talking USSD simulator                 WhatsApp Cloud API test number
          | POST callback                                   | Meta webhook
          v                                                 v
   /webhooks/ussd                                   /webhooks/whatsapp
          |                                                 |
          +----------------+--------------------------------+
                           |
                  Channel adapters
           (parse and format messages only)
                           |
                 Shared domain services
             - validate crop/quantity/county
             - create farmer demo listing
             - find matching buyer requests
             - return market prices + provenance
             - record anonymous test events
                           |
                   SQLite data store
           listings | buyer_requests | market_prices
                sessions | anonymous_events
                           |
                /api/v1 JSON endpoints
          (debugging, contract tests, future clients)
```

**Rule:** Channel code must not implement its own matching logic or maintain a separate list of buyers. Both channel adapters call the same service. This is what makes a USSD-versus-WhatsApp comparison meaningful.

**Why this stack?** A single TypeScript service is easy for the team to share and test. Express handles HTTP webhooks; SQLite gives structured local storage without requiring a cloud database. **This is a proposal, not a stack mandated by Milestone 3.** If the repository already uses something else, keep the existing toolchain and preserve the contracts below.

### Recommended repository structure

```text
sokolink/
├── IMPLEMENTATION_PLAN.md          # This file; checkboxes + decisions
├── README.md                       # Quickstart and demo commands
├── .env.example                    # Variable names only, NO SECRETS
├── .gitignore
├── package.json
├── tsconfig.json
├── data/
│   └── demo-seed.json              # Clearly tagged synthetic data
├── src/
│   ├── index.ts                    # Server listener
│   ├── app.ts                      # Express setup and route registration
│   ├── config.ts                   # Env validation / demo config
│   ├── db/
│   │   ├── schema.sql
│   │   ├── connection.ts
│   │   └── seed.ts
│   ├── domain/
│   │   ├── types.ts                # Shared schema/types
│   │   └── validation.ts
│   ├── services/
│   │   ├── listings.ts
│   │   ├── matching.ts
│   │   ├── prices.ts
│   │   └── events.ts
│   ├── routes/
│   │   └── api.ts
│   └── channels/
│       ├── ussd/
│       │   ├── route.ts            # Africa's Talking callback
│       │   └── flow.ts             # USSD menu state logic
│       └── whatsapp/
│           ├── webhook.ts         # Verification and incoming messages
│           ├── client.ts          # Send messages via Cloud API
│           └── flow.ts            # Conversation state machine
├── tests/
│   ├── matching.test.ts
│   ├── api.test.ts
│   ├── ussd.test.ts
│   └── whatsapp.test.ts
└── evidence/
    ├── README.md                   # Date, method, tester type, limitations
    └── .gitkeep
```

Never commit `.env`, `data/*.db`, raw phone numbers, participant recordings, or private research notes to a public repository. `evidence/` should contain only consented/redacted screenshots and non-identifying metrics.

---

## 4. Setup: what each teammate needs

### Shared tools (everyone who codes)

- [ ] Get access to **one GitHub repository** and a **GitHub Projects board** with `Backlog`, `In Progress`, `Review`, `Done`.
- [ ] Install **Git**, **Node.js 22+** (use the same major version across machines), and **npm**.
- [ ] Install a code editor (VS Code is fine) and use a terminal.
- [ ] Install **Postman** or use `curl` to test JSON endpoints.
- [ ] Choose one owner for the public **HTTPS tunnel** during sandbox testing (e.g., ngrok), so callback URLs do not constantly change.
- [ ] Decide where the test server lives when it needs to receive public webhook requests (local computer + tunnel is sufficient for sandbox work).
- [ ] Keep credentials in local `.env` files. Share secrets **only through a secure approved channel**, never GitHub issues or iMessage screenshots.

### Initial project creation — do this **once** (Wellington + Fiifi)

**Current foundation:** Node.js 24 LTS is the documented target; TypeScript, Express, `/health`, and local verification scripts are implemented. Use `README.md` for the runnable setup. Database and channel work below remains planned.

These commands apply **only if starting a new repository**, not if there is already a working app:

```bash
mkdir sokolink && cd sokolink
git init
npm init -y
npm install express dotenv zod better-sqlite3
npm install -D typescript tsx @types/node @types/express \
  @types/better-sqlite3 vitest supertest @types/supertest
npx tsc --init
```

- [x] Configure TypeScript for a Node.js server: ES modules, NodeNext resolution, and `.js` import specifiers (`tsconfig.json`, `tsconfig.build.json`).
- [x] Add `dev`, `build`, `start`, `typecheck`, and `test` scripts to `package.json`; tests use Node's built-in test runner with Supertest.
- [ ] Add `db:seed` after database initialization and seed code exists.
- [x] Create `GET /health` that returns `{"status":"ok"}` (`src/routes/health.ts`, `tests/health.test.ts`).
- [ ] Create database migration/initialization and deterministic demo seed script.
- [x] Add `.env.example`, `.gitignore`, `README.md`, and a manual test command (`npm test`).
- [ ] Push a base PR and get one teammate to verify they can clone, `npm install`, seed, and start the app.

**Expected local workflow once the files/scripts exist:**

```bash
cp .env.example .env
npm install
# npm run db:seed  # Planned; database/seed code is not implemented yet.
npm run dev
curl http://localhost:3000/health
npm run typecheck
npm test
```

> `npm run dev`, `npm test`, `npm run typecheck`, and `npm run build` are implemented locally. `npm run db:seed` remains planned. No database or channel integration is implemented.

### Proposed `.env.example` keys

```dotenv
PORT=3000
NODE_ENV=development
DATABASE_PATH=./data/sokolink.db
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

**Local callback test:**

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

### KAMIS market prices (Wellington + Fiifi)

- [ ] Inspect the public KAMIS pages and record what fields are available (crop, grade, market, county, unit, wholesale/retail, date).
- [ ] Determine whether an **authorized, documented machine-readable access method** exists. Do **not** assume the public website provides an official API.
- [ ] If integration is not documented or feasible, seed **synthetic prices** and label them `synthetic_demo`; do not scrape or claim freshness/verification.
- [ ] If an authorized KAMIS snapshot is used, include the **source URL, observation date, market, price type, currency, unit, and retrieval date**. A market's wholesale/retail price is **not** automatically a buyer's offered price.
- [ ] Display an unambiguous indicator in the UI: `Sample price (not live)` or `KAMIS observation [date]`, as appropriate.

Public portal for investigation: <https://kamis.kilimo.go.ke/>. This plan **does not claim** KAMIS offers an API.

---

## 5. Shared data model — contract to approve before implementation

Use common canonical IDs, not free-text strings that differ between channels. Start with `cropId = "maize"` and `countyId = "kisumu"` **only as synthetic demo defaults pending team confirmation**.

| Entity | Required fields | Important notes |
| --- | --- | --- |
| `FarmerListing` | `id`, `cropId`, `countyId`, `quantityKg`, `createdAt`, `sourceChannel` | Prototype listing created from the farmer's task; no public phone stored |
| `BuyerRequest` | `id`, `cropId`, `countyId`, `minQuantityKg`, `displayName`, `status`, `sourceType` | Seed data initially synthetic; no invented real buyer contact or verified claims |
| `MarketPrice` | `id`, `cropId`, `countyId`, `marketName`, `pricePerKgKes`, `priceType`, `observedAt`, `sourceType`, `sourceUrl` | `sourceType` = `synthetic_demo` or `kamis_observation`; dates and provenance matter |
| `ConversationSession` | `id`, `channel`, `state`, `dataJson`, `updatedAt` | WhatsApp state; use ephemeral hashed sender identifiers where possible; set expiry |
| `TestEvent` | `id`, `channel`, `anonymousSessionId`, `eventType`, `step`, `timestamp` | No raw phone numbers or interview identities; clearly label simulated/proxy runs |

**Matching rule v1:** Return active buyer requests where `buyer.cropId === listing.cropId`, `buyer.countyId === listing.countyId`, and `listing.quantityKg >= buyer.minQuantityKg`. Sort consistently by ID for reproducible comparisons. If no match, return an empty list with a clear message. **County match is not actual travel distance**; never call it verified "nearby" matching.

**Validation:** Quantity must be a finite positive number and below a reasonable agreed cap; crop/county IDs must exist in the canonical catalog; reject missing/unknown fields with clear responses. Preserve integer quantities in the USSD demo if easier. Do not collect names or exact addresses to run the first demonstration.

### Example *synthetic* seed record

```json
{
  "id": "buyer-demo-001",
  "cropId": "maize",
  "countyId": "kisumu",
  "minQuantityKg": 25,
  "displayName": "DEMO Buyer A (not a real buyer)",
  "status": "active",
  "sourceType": "synthetic_demo"
}
```

A price fixture may use `pricePerKgKes: 55` **only when visibly marked as fabricated demo data**; don't present any invented number as a real market observation.

---

## 6. Shared API contract v1 — the channels both depend on this

**Content:** JSON for `/api/v1/*`; USSD webhook returns plain text; WhatsApp webhook receives Meta's JSON shape.

| Method + path | Input | Output | Owner |
| --- | --- | --- | --- |
| `GET /health` | none | `{ "status": "ok" }` | Wellington |
| `GET /api/v1/catalog` | none | available crops + counties | Wellington + Samuel |
| `POST /api/v1/listings` | `{ cropId, countyId, quantityKg, sourceChannel }` | `{ listing: { id, ... } }` | Wellington + Fiifi |
| `GET /api/v1/buyer-requests?cropId=...&countyId=...&quantityKg=...` | validated query | `{ requests: [...], dataMode: "demo" }` | Wellington + Fiifi |
| `GET /api/v1/market-prices?cropId=...&countyId=...` | validated query | `{ prices: [...], dataMode: "demo" }` | Wellington + Fiifi |
| `POST /webhooks/ussd` | form-encoded AT callback | `CON ...` or `END ...` | Samuel + Wellington |
| `GET /webhooks/whatsapp` | Meta verification query | challenge or 403 | Fiifi + Wellington |
| `POST /webhooks/whatsapp` | Meta event | 200 after verified receipt; send response separately | Fiifi + Wellington |

**Important architectural choice:** The adapters should call **shared service functions directly** in the same Node process. The `/api/v1` endpoints simply expose those services for tests/diagnostics. Do **not** make a USSD handler call its own server over HTTP; that adds failure points for no benefit.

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
    "createdAt": "2026-11-15T00:00:00Z"
  }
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
      "displayName": "DEMO Buyer A (not a real buyer)",
      "status": "active",
      "sourceType": "synthetic_demo"
    }
  ],
  "dataMode": "demo"
}
```

**Error behavior:** `400` for invalid crop/county/quantity, `404` only for a genuinely nonexistent resource, `500` for unexpected server failures (no credential leakage). A valid search with zero matches returns `200` and `requests: []`.

### Integration rule

- [ ] Agree on JSON shapes and field naming above **before** splitting branches.
- [ ] Put domain TypeScript types/validation into a shared module.
- [ ] Add at least one contract test using the same fixture through both channels.
- [ ] Announce any API/schema change to Samuel and Fiifi **before merging**.

---

## 7. End-to-end user flows

### USSD (Samuel leads, Wellington helps)

One possible short-menu path (actual menus can change after team review):

```text
text = ""                -> CON Welcome to SokoLink (DEMO)\n1. Find a buyer\n2. Market prices
text = "1"               -> CON Crop\n1. Maize
text = "1*1"             -> CON County\n1. Kisumu
text = "1*1*1"           -> CON Quantity in kg?
text = "1*1*1*50"        -> END DEMO: 1 matching buyer request. Ref: buyer-demo-001
```

The Africa's Talking `text` parameter is a cumulative, `*`-separated path. Implement input checking at each step and cap the displayed results so menus stay compact. An alternate `2` branch can show a **sample** market price; do not silently imply it's live.

- [ ] Root menu and valid branching
- [ ] Crop/county/quantity validation
- [ ] Shared matching service invoked
- [ ] Correct `CON`/`END` and `text/plain` response
- [ ] Invalid input, zero results, and errors
- [ ] Unit tests for cumulative `text` and simulator screenshots

### WhatsApp (Fiifi leads, Wellington helps)

Conversation state machine (implement the same underlying task):

```text
User: hi          -> Bot: SokoLink DEMO. Reply 1 to find a buyer.
User: 1           -> Bot: Choose crop: 1. Maize
User: 1           -> Bot: Choose county: 1. Kisumu
User: 50          -> Bot: DEMO: 1 matching buyer request ... (sample data)
```

The WhatsApp adapter uses short-lived per-conversation state because message events arrive separately. Parse incoming text events safely; ignore unrelated status callbacks; do not attempt to answer all event types as messages. The adapter must call the same `createListing()` and `findBuyerRequests()` services as USSD.

- [ ] Meta webhook verification
- [ ] POST signature verification and fast acknowledgment
- [ ] Outbound text-message request through Cloud API
- [ ] Conversation state + reset/start-over command
- [ ] Invalid input, zero results, duplicate message handling
- [ ] Automated flow tests with a mocked Meta client
- [ ] Test-number screenshots if accessible

### Shared parity check

For `maize + kisumu + 50 kg`, **both channels** must return the same matching buyer request IDs and demo-data warning. Different phrasing is fine; different matching decisions are a defect.

---

## 8. Implementation order and task checklist

### Phase A — unblock the team first (highest priority)

- [ ] **A1 — All:** Confirm one crop, county, core task, units, and demo/data disclaimers. **Dependency:** none.
- [ ] **A2 — Wellington + Samuel:** Agree on entity fields, endpoint paths, matching rule, error shapes. **Dependency:** A1.
- [ ] **A3 — Wellington:** Publish baseline repo, dependencies, `.env.example`, and `/health`. **Dependency:** none. **Partial:** local foundation and checks complete; commit/push, publication, and teammate review remain pending.
- [ ] **A4 — Wellington + Fiifi:** Create `schema.sql`, seed records, data access layer, domain types. **Dependency:** A1–A2.
- [ ] **A5 — Wellington:** Implement matching service and API/contract tests. **Dependency:** A4.

### Phase B — build independently against the locked contract

- [ ] **B1 — Samuel (+ Wellington review):** USSD menu flow and callback, initially with fixture/mocked service. **Dependency:** A2; does *not* require A5 to be finished.
- [ ] **B2 — Fiifi (+ Wellington review):** WhatsApp state machine and mocked Meta client, initially with fixture/mocked service. **Dependency:** A2; does *not* require live Meta setup.
- [ ] **B3 — Wellington + Fiifi:** Inspect KAMIS access, document provenance, add `synthetic_demo` price fixture or a justified authorized snapshot. **Dependency:** A2; live KAMIS API is *not* required.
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
- [ ] Wrong crop/county produces zero matches.
- [ ] Quantity below a buyer's minimum does not match.
- [ ] Missing, zero, negative, or nonsensical quantity is rejected.
- [ ] USSD replies always start with `CON ` or `END ` and cover invalid navigation.
- [ ] WhatsApp webhook verification rejects the wrong token.
- [ ] WhatsApp POST rejects invalid signatures (when integrated) and deduplicates message IDs.
- [ ] Both adapters call the **same** service for matching.
- [ ] Demo source labels and price dates/sources appear correctly.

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
| Teammates implement incompatible shapes | USSD/WhatsApp each hardcode their own buyers | Lock contract and add parity test before integration | Wellington + Samuel |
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
| | | | | |
| | | | | |

### Definition of Done for an individual checklist item

Only tick a task if its **deliverable exists**, another teammate can **reproduce or inspect it**, the relevant **test/check** passes (or limitation is noted), and the **issue/PR/screenshot** is linked. A box is not done just because code was typed.

---

## References and source boundaries

**Project source (assignments, original timeline, roles, communication, and contribution plan):** `SokoLink_Milestone_3_Work_Plan.pdf`, pp. 1–3, supplied by the team.
**Proposed engineering choices** (TypeScript, SQLite, endpoint names, schemas, example dry-maize/Kisumu demo, sample data, branching strategy) are **recommendations in this document, not claims that the team already selected or built them**.

**Provider/technical references:**

1. Africa's Talking sandbox setup: <https://help.africastalking.com/en/articles/1170660-how-do-i-get-started-on-the-africa-s-talking-sandbox>
2. Africa's Talking Node.js USSD callback conventions: <https://africastalkingltd.gitbooks.io/mobile-communication-apis/content/node_js/programmer_level.html>
3. Meta WhatsApp Business Platform overview: <https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/>
4. Meta webhook verification and event signatures: <https://developers.facebook.com/docs/graph-api/webhooks/getting-started/>
5. WhatsApp Business policy (service window/templates): <https://whatsappbusiness.com/policy/>
6. KAMIS public market portal for feasibility assessment: <https://kamis.kilimo.go.ke/>

**Next action:** Agree on **Section 2**, then complete **Phase A**. Samuel and Fiifi can start mocked adapters after **A2**, without waiting for the rest of Wellington's backend to be completed.
