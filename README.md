# SokoLink

Low-bandwidth buyer discovery platform for Kenyan smallholder farmers.

The application provides `GET /health`, three REST endpoints, and USSD/WhatsApp
adapters backed by one shared catalog, listing, and buyer-search service during normal startup.
All buyer data are demonstration data, not real or verified buyers. Farmer
listings persist in SQLite during normal startup; channel sessions remain in
memory. Market-price functionality remains unimplemented.

## Requirements

Use the latest patched **Node.js 24 LTS** release with npm. The project records
this major version in `.nvmrc` and `package.json` (`engines.node: "24.x"`). Node 24
is a [supported LTS release](https://nodejs.org/en/about/previous-releases).

The locally installed Node 25.4.0 is outside the project's supported version and
the Node 25 release line is end-of-life. Switch to Node 24 for normal development;
the npm engine warning on Node 25 indicates this version mismatch.

If you already use nvm:

```bash
nvm install
nvm use
node --version
```

Otherwise, install Node 24 using your preferred Node version manager or the
[official downloads](https://nodejs.org/en/download).

## Install and develop

From the repository root:

```bash
npm ci
cp .env.example .env
npm run dev
```

The server defaults to port 3000. Edit `PORT` in `.env` to change it; the value must
be an integer from 1 to 65535. Existing environment variables take precedence over
`.env`. The development server restarts when imported source files change.

In another terminal:

```bash
curl http://localhost:3000/health
```

Expected response:

```json
{"status":"ok"}
```

## SQLite listing storage

`npm ci` installs `better-sqlite3` and its TypeScript types; no separate database
server is required. The driver is a native module, so keep Node 24 active when
installing and running the project. The installed driver has been tested on
Node 24.22.3. See the [driver API](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md).

The normal server and USSD demo runner read this setting from `.env`:

```dotenv
DATABASE_PATH=./data/sokolink.db
```

This is also the default when the variable is absent. Relative paths are resolved
from the working directory; run commands from the repository root. Missing parent
directories are created automatically. An empty path is rejected rather than
silently falling back to temporary storage. Schema initialization is transactional
and repeatable; it preserves existing rows.

The single `farmer_listings` table contains exactly `id`, `cropId`, `countyId`,
`quantityKg`, `sourceChannel`, and `createdAt`. IDs and UTC timestamps are generated
by the shared service. The strict table enforces required fields, a unique primary
key, approved crop/county/channel values, and whole quantities from 1 to 10,000 kg.
An index on `createdAt` supports chronological inspection. No buyer, session,
message-ID, or price tables are created.

Each running server owns one database connection and injects one SQLite-backed
service into REST, USSD, and WhatsApp. Writes commit before listing creation
succeeds. File databases use WAL mode and full synchronization. Ctrl+C/SIGTERM
stops the HTTP listener, then closes the database; startup/listen failures also
release owned resources. Database errors propagate to the existing generic API
or channel error handling.

Listings survive restarts. Processes using the same file can see committed
listings, but their conversation and deduplication state remains separate and is
lost on restart. A replay after restart can therefore create another listing.
This remains a local demo without durable exactly-once processing, a backup
workflow, or automatic schema migrations. Future schema/catalog changes need an
explicit upgrade plan. Buyer fixtures and catalog values remain deterministic
code fixtures; buyers are synthetic and matching rules are unchanged.

If the SQLite CLI is installed, inspect the default file with:

```bash
sqlite3 -readonly ./data/sokolink.db \
  'SELECT id, cropId, countyId, quantityKg, sourceChannel, createdAt FROM farmer_listings ORDER BY createdAt;'
```

To reset local demo listings, stop the application first, then run:

```bash
sqlite3 ./data/sokolink.db 'DELETE FROM farmer_listings;'
```

Use your configured path in these commands if it differs. This deletes all
listings in that file; restarting the app also clears its in-memory sessions.
There is no listing-read/delete HTTP endpoint. Database files, WAL/SHM files, and
local `.env` files are already excluded by `.gitignore`; use a `.db`, `.sqlite`,
or `.sqlite3` extension for custom local database files.

For an isolated demo, choose another file or explicitly request temporary storage:

```bash
DATABASE_PATH=./data/ussd-demo.db npm run demo:ussd
# Or discard listings when this demo exits:
DATABASE_PATH=:memory: npm run demo:ussd
```

## REST API demo

Start the local server with `npm run dev` as above. The approved
[API contract](API_CONTRACT.md) defines these implemented routes:

| Method and path | Input | Success |
| --- | --- | --- |
| `GET /api/v1/catalog` | None | `200`, canonical catalog |
| `POST /api/v1/listings` | JSON listing input | `201`, created listing |
| `GET /api/v1/buyer-requests` | `cropId`, `countyId`, `quantityKg` query fields | `200`, matching requests |

**SYNTHETIC DEMO:** Buyer records are fabricated and do not establish real demand
or verified buyers. All successful API responses include `dataMode: "demo"`.
Listings persist in the configured SQLite file; channel sessions disappear on
restart. Creating a listing does not contact a buyer or place an order. Repeating
a listing POST can create another listing.

Retrieve the catalog:

```bash
curl http://localhost:3000/api/v1/catalog
```

Response (`200`):

```json
{"crops":[{"id":"maize","label":"Dry maize"}],"counties":[{"id":"kisumu","label":"Kisumu County"}],"dataMode":"demo"}
```

Create a listing with the four required fields. Quantity must be a JSON number;
`sourceChannel` must be `ussd` or `whatsapp`. IDs/timestamps and other extra fields
are rejected.

```bash
curl -i http://localhost:3000/api/v1/listings \
  -H 'Content-Type: application/json' \
  -d '{"cropId":"maize","countyId":"kisumu","quantityKg":50,"sourceChannel":"ussd"}'
```

Response (`201`); the server-generated ID and timestamp below are illustrative:

```json
{"listing":{"cropId":"maize","countyId":"kisumu","quantityKg":50,"sourceChannel":"ussd","id":"c4afef69-1c86-45bc-af5b-82e17c2047a7","createdAt":"2026-11-16T12:00:00.000Z"},"dataMode":"demo"}
```

Search active buyer requests by exact crop/county and inclusive minimum quantity:

```bash
curl 'http://localhost:3000/api/v1/buyer-requests?cropId=maize&countyId=kisumu&quantityKg=50'
```

Response (`200`) using the current synthetic fixture:

```json
{"requests":[{"id":"buyer-demo-001","cropId":"maize","countyId":"kisumu","minQuantityKg":25,"displayName":"Synthetic demo buyer","status":"active","sourceType":"synthetic_demo"}],"dataMode":"demo"}
```

The same request with `quantityKg=10` succeeds (`200`) with
`{"requests":[],"dataMode":"demo"}`. Unknown IDs return validation errors:

```bash
curl -i 'http://localhost:3000/api/v1/buyer-requests?cropId=beans&countyId=kisumu&quantityKg=50'
```

Response (`400`):

```json
{"error":{"code":"VALIDATION_ERROR","message":"Request validation failed.","details":[{"field":"cropId","message":"Unknown cropId. Use the catalog."}]}}
```

Quantities are whole kilograms from 1 through 10,000. Query quantities must be
digit-only strings; signs, decimals, exponents, and partial values are rejected.
Missing, extra, and repeated query fields are rejected; GET requests accept no
body. Malformed JSON returns `400` / `INVALID_JSON`; unknown API routes return
`404` / `NOT_FOUND`; unexpected service failures return a generic
`500` / `INTERNAL_ERROR`. Error envelopes follow contract section 5.
`/api/v1/buyers/search` is not an alias. The optional market-price endpoint is
not implemented.

## Verify and build

```bash
npm test
npm run typecheck
npm run build
npm start
```

`npm test` uses Node's built-in test runner and Supertest. Complete REST, USSD,
and signed WhatsApp journeys at 50, 25, and 10 kg use one explicitly injected
SQLite service and an isolated temporary file per test. Tests inspect stored rows
before completion, after invalid input, after successful creation, and after
duplicate deliveries. They check canonical choices, generated IDs/timestamps,
buyer-ID parity, zero matches, and synthetic warnings.

Additional checks cover concurrent duplicate callbacks/message IDs, search failure
after commit, actual SQLite write failures and recovery, interrupted/reset tasks,
independent users, controlled-clock expiry, and application reconstruction.
A fresh Node process reopens records originally created through all three
interfaces. Existing startup/shutdown and repeated-signal tests remain in place.
Sessions and deduplication state are expected to start fresh after reconstruction;
committed listing rows remain. Repeating a REST listing POST still creates a new
record, as specified by the contract.

The WhatsApp test sender queues replies by recipient with bounded waits. An HTTP
200 acknowledges receipt; tests wait for the simulated reply before asserting
processing results. No live messages are sent. Tests need no provider credentials,
use only `:memory:` or temporary SQLite files, clean up their connections/files,
and never open the developer's local database. They use local test listeners
rather than the development server.

To run just the application and persistence integration suites:

```bash
node --import tsx --test tests/app-integration.test.ts tests/sqlite.test.ts
```

These are synthetic local engineering checks, not evidence of provider delivery,
real buyers, or farmer usability. Type checking includes source and tests; the
build writes only application code to `dist/`.
`npm start` runs the compiled application and reads `.env`.

## Structure

```text
src/
  app.ts             Express app and route registration
  index.ts           Environment loading, port validation, and server listener
  server.ts          SQLite-backed startup and connection/shutdown lifecycle
  domain/            Approved models, canonical catalog, and validation
  routes/health.ts   GET /health
  routes/api/        Catalog, listings, buyer search, and API error handling
  services/          Shared domain logic, in-memory demo, and SQLite-backed service
  db/                Database opening and idempotent listing schema initialization
  channels/          USSD and WhatsApp adapters
tests/
  *.test.ts          Domain, service, channel, and application integration tests
  helpers/           Temporary SQLite fixtures, signed callbacks, and queued mock replies
```

`src/index.ts` and `scripts/ussd-demo.ts` use `startServer()` to open SQLite and
pass one service object through `createApp({ services })` to the API router and
both channel flows. Importing `app.ts` opens no database and starts no listener.
`createApp()` retains an in-memory service default for tests; tests can inject one
`services: SharedServices` object backed by an isolated SQLite database, plus a
mock WhatsApp `sender`. Callers that open a database directly own its closure.
JSON parsing is scoped to listing POSTs; WhatsApp signature verification still
receives its raw request body.
The interface is defined in `src/services/types.ts` using the approved domain models.
Listing creation and buyer matching share their existing implementation across
both storage choices. This is a local demonstration, not a production-readiness
guarantee; persistent listings do not make session state durable.
Keep local `.env` files and SQLite databases out of Git.

## WhatsApp prototype

`GET /webhooks/whatsapp` verifies Meta's subscription challenge using
`META_VERIFY_TOKEN`. `POST /webhooks/whatsapp` requires a valid
`X-Hub-Signature-256` computed over the raw request body with `META_APP_SECRET`.
Set `META_ACCESS_TOKEN`, `META_PHONE_NUMBER_ID`, and `META_API_VERSION` to send
replies through the WhatsApp Cloud API. Configure these in `.env`, use an HTTPS
tunnel, register its `/webhooks/whatsapp` URL with Meta, subscribe to messages,
and use an approved test recipient. Never commit credentials or real phone numbers.

Normal startup uses the SQLite-backed shared service for `getCatalog`,
`createListing`, and `findBuyerRequests`; buyer results remain synthetic.
`createApp({ services, sender })` can
replace the backend and outbound transport for tests. Automated WhatsApp and
cross-channel integration tests use synthetic data and a simulated sender:

```bash
npm test
npm run typecheck
npm run build
```

To check verification locally after setting `META_VERIFY_TOKEN` and starting the
server, run the command below; the response should be `123`.

```bash
curl -G http://localhost:3000/webhooks/whatsapp \
  --data-urlencode 'hub.mode=subscribe' \
  --data-urlencode 'hub.verify_token=YOUR_TOKEN' \
  --data-urlencode 'hub.challenge=123'
```
The tests also exercise signed POST requests without Meta credentials.

Sessions and processed message outcomes are held only in process memory. Tasks
expire after 15 minutes of inactivity; expired task records are discarded when
that sender next writes, and message outcomes are pruned on later traffic after
15 minutes; restarts and multiple instances do not share state.
There is no durable exactly-once or outbound delivery guarantee. A failed search
can be retried with a new message without creating a second listing while the
session remains alive. Local shared-backend integration is covered by automated
tests; live Meta delivery remains unverified. Simulated results are not evidence
of real buyers or farmer testing.

## USSD prototype

`POST /webhooks/ussd` accepts Africa's Talking form-encoded `sessionId`,
`serviceCode`, `phoneNumber`, and cumulative `text`. The adapter uses the same
`SharedServices` instance as WhatsApp for catalog, listing creation, and matching.
Normal startup supplies the SQLite-backed implementation with synthetic buyers.
Automated tests do not establish sandbox connectivity or farmer usability. No phone number is
included in a listing or intentionally logged.

Listing IDs and completed replies are retained for 15 minutes from the last
timestamp recorded for final-input processing. Returning a cached reply does not
update that timestamp or extend expiry. A retry that resumes listing/search work
after a failure records a new timestamp while reusing any retained listing ID.
Expired records are removed on subsequent callbacks; replaying the final input
after expiry can create another listing. This process-local protection is lost on
restart and is not a durable exactly-once guarantee. The contract leaves USSD
deduplication retention open; its 15-minute inactivity requirement applies to
WhatsApp, not this USSD cache.

For a local callback using normal startup, run `npm run dev` and send:

```bash
curl -X POST http://localhost:3000/webhooks/ussd \
  --data-urlencode 'sessionId=demo-1' --data-urlencode 'serviceCode=*123#' \
  --data-urlencode 'phoneNumber=+254700000000' --data-urlencode 'text=1*1*50'
```

Alternatively, `npm run demo:ussd` starts the same configured application on
localhost port 3001. In another terminal send:

```bash
curl -X POST http://127.0.0.1:3001/webhooks/ussd \
  --data-urlencode 'sessionId=demo-1' --data-urlencode 'serviceCode=*123#' \
  --data-urlencode 'phoneNumber=+254700000000' --data-urlencode 'text=1*1*50'
```

Use `text=` for the first screen, `1` for the second, and `1*1` for the
quantity prompt. Use a new session ID for a different completed attempt. Both
startup paths use the same service-construction and lifecycle code. They share
listings when configured with the same file, while sessions remain process-local.
These local checks do not establish an Africa's Talking sandbox connection,
durable deduplication, or real buyers.
