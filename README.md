# SokoLink

Low-bandwidth buyer discovery platform for Kenyan smallholder farmers.

The application provides `GET /health` and USSD/WhatsApp adapters backed by one
shared synthetic catalog, listing, and buyer-search service during normal startup.
All buyer data are demonstration data, not real or verified buyers. Listings and
sessions exist only in memory. Database storage, REST `/api/v1` endpoints, and
market-price functionality remain unimplemented.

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

## Verify and build

```bash
npm test
npm run typecheck
npm run build
npm start
```

`npm test` uses Node's built-in test runner and Supertest for domain, service,
channel, and HTTP integration checks, including signed WhatsApp requests with a
simulated sender. Tests do not require provider credentials or start the development
listener. Type checking includes source and tests; the build writes only
application code to `dist/`.
`npm start` runs the compiled application and reads `.env`.

## Structure

```text
src/
  app.ts             Express app and route registration
  index.ts           Environment loading, port validation, and server listener
  domain/            Approved models, canonical catalog, and validation
  routes/health.ts   GET /health
  services/          SharedServices interface and in-memory synthetic service
  db/                Reserved for database code
  channels/          USSD and WhatsApp adapters
tests/
  *.test.ts          Domain, service, channel, and application integration tests
```

`createApp()` creates one synthetic service instance and passes it to both channel
flows. `src/index.ts` starts the exported application. Tests can inject one
`services: SharedServices` object for both adapters and a mock WhatsApp `sender`.
The interface is defined in `src/services/types.ts` using the approved domain models.
Separate application instances/processes have separate in-memory data. This is a
local demonstration with no persistence or production-readiness guarantee.
Keep local `.env` files and SQLite databases out of Git.

## WhatsApp prototype

`GET /webhooks/whatsapp` verifies Meta's subscription challenge using
`META_VERIFY_TOKEN`. `POST /webhooks/whatsapp` requires a valid
`X-Hub-Signature-256` computed over the raw request body with `META_APP_SECRET`.
Set `META_ACCESS_TOKEN`, `META_PHONE_NUMBER_ID`, and `META_API_VERSION` to send
replies through the WhatsApp Cloud API. Configure these in `.env`, use an HTTPS
tunnel, register its `/webhooks/whatsapp` URL with Meta, subscribe to messages,
and use an approved test recipient. Never commit credentials or real phone numbers.

The default application uses the shared synthetic service for `getCatalog`,
`createListing`, and `findBuyerRequests`. `createApp({ services, sender })` can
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
Normal startup supplies the in-memory synthetic implementation. Automated tests
do not establish sandbox connectivity or farmer usability. No phone number is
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
startup paths use the same service-construction code; each process has its own
in-memory data. These local checks do not establish an Africa's Talking sandbox
connection, durable storage, or real buyers.
