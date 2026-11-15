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
