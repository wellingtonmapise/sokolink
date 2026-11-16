# SokoLink

Low-bandwidth buyer discovery platform for Kenyan smallholder farmers.

The current backend foundation provides `GET /health`, returning HTTP 200 with
`{"status":"ok"}`. Database storage, buyer matching, business API endpoints, USSD,
and WhatsApp integration are planned and are not implemented yet.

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

`npm test` uses Node's built-in test runner with Supertest to check the HTTP status,
JSON content type, and exact health response. Tests import the Express app without
starting the development listener or requiring external services. Type checking
includes source and tests; the build writes only application code to `dist/`.
`npm start` runs the compiled application and reads `.env`.

## Structure

```text
src/
  app.ts             Express app and route registration
  index.ts           Environment loading, port validation, and server listener
  routes/health.ts   GET /health
  services/          Reserved for shared business services
  db/                Reserved for database code
  channels/          Reserved for USSD and WhatsApp adapters
tests/
  health.test.ts     Health endpoint test
```

Future routes and channel adapters will call shared services inside this one Node
application. The reserved directories contain only `.gitkeep` placeholders.
Keep local `.env` files and SQLite databases out of Git.

## WhatsApp prototype

`GET /webhooks/whatsapp` verifies Meta's subscription challenge using
`META_VERIFY_TOKEN`. `POST /webhooks/whatsapp` requires a valid
`X-Hub-Signature-256` computed over the raw request body with `META_APP_SECRET`.
Set `META_ACCESS_TOKEN`, `META_PHONE_NUMBER_ID`, and `META_API_VERSION` to send
replies through the WhatsApp Cloud API. Configure these in `.env`, use an HTTPS
tunnel, register its `/webhooks/whatsapp` URL with Meta, subscribe to messages,
and use an approved test recipient. Never commit credentials or real phone numbers.

The shared services are not implemented yet. `createApp` accepts injected
`services` and `sender` for integration; the default services deliberately fail
with a generic message. Wire the approved `getCatalog`, `createListing`, and
`findBuyerRequests` services before attempting an end-to-end test. The automated
WhatsApp tests use explicitly synthetic fixtures and a simulated sender:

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
session remains alive. Live Meta delivery and shared-backend integration remain
unverified; simulated results are not evidence of real buyers or farmer testing.
