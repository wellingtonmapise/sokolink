import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { request as httpRequest, type Server } from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import request from "supertest";
import { createApp } from "../src/app.js";
import { initializeDatabase, openDatabase } from "../src/db/database.js";
import { getCatalog } from "../src/domain/catalog.js";
import type { BuyerRequest, CreateListingInput, FarmerListing } from "../src/domain/types.js";
import { ValidationError } from "../src/domain/validation.js";
import { startServer } from "../src/server.js";
import { createSqliteService } from "../src/services/sqlite.js";
import { callback, readListings, temporaryDatabase, webhookHarness, withTimeout } from "./helpers/integration.js";

const input: CreateListingInput = { cropId: "maize", countyId: "kisumu", quantityKg: 50, sourceChannel: "ussd" };

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => { if (error) reject(error); else resolve(); });
  });
}

test("SQLite initialization creates exactly the listing fields and chronological index", (t) => {
  const database = openDatabase(":memory:");
  t.after(() => { database.close(); });
  const columns = database.pragma("table_info(farmer_listings)") as { name: string; notnull: number; pk: number }[];
  assert.deepEqual(columns.map((column) => column.name), ["id", "cropId", "countyId", "quantityKg", "sourceChannel", "createdAt"]);
  assert.ok(columns.every((column) => column.notnull === 1));
  assert.equal(columns[0].pk, 1);
  assert.ok(database.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = ?").get("idx_farmer_listings_created_at"));
  assert.deepEqual(database.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all(), [{ name: "farmer_listings" }]);
});

test("repeated schema initialization preserves existing listings", async (t) => {
  const database = openDatabase(":memory:");
  t.after(() => { database.close(); });
  const listing = await createSqliteService(database).createListing(input);
  initializeDatabase(database);
  initializeDatabase(database);
  assert.deepEqual(database.prepare("SELECT * FROM farmer_listings").all(), [listing]);
});

test("file initialization creates parent directories and configures WAL and full synchronization", (t) => {
  const fixture = temporaryDatabase(t);
  const database = fixture.open();
  assert.ok(existsSync(fixture.filename));
  assert.equal(database.pragma("journal_mode", { simple: true }), "wal");
  assert.equal(database.pragma("synchronous", { simple: true }), 2);
});

test("DATABASE_PATH selects an isolated file when no explicit path is supplied", (t) => {
  const fixture = temporaryDatabase(t);
  const previous = process.env.DATABASE_PATH;
  process.env.DATABASE_PATH = fixture.filename;
  try {
    const database = openDatabase();
    try { assert.equal(database.name, fixture.filename); }
    finally { database.close(); }
  } finally {
    if (previous === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previous;
  }
});

test("separate in-memory SQLite databases do not share listings", async (t) => {
  const first = openDatabase(":memory:");
  const second = openDatabase(":memory:");
  t.after(() => { first.close(); second.close(); });
  await createSqliteService(first).createListing(input);
  assert.equal(second.prepare("SELECT count(*) FROM farmer_listings").pluck().get(), 0);
});

test("SQLite constraints reject invalid rows and duplicate listing IDs", (t) => {
  const database = openDatabase(":memory:");
  t.after(() => { database.close(); });
  const insert = database.prepare(`
    INSERT INTO farmer_listings (id, cropId, countyId, quantityKg, sourceChannel, createdAt)
    VALUES (@id, @cropId, @countyId, @quantityKg, @sourceChannel, @createdAt)
  `);
  const listing = { ...input, id: "schema-test-listing", createdAt: "2026-11-17T12:00:00.000Z" };
  for (const override of [
    { id: null }, { id: "" }, { cropId: "beans" }, { countyId: "nairobi" },
    { quantityKg: 0 }, { quantityKg: 10001 }, { quantityKg: 1.5 }, { quantityKg: null },
    { sourceChannel: "web" }, { createdAt: null }, { createdAt: "" },
  ]) assert.throws(() => insert.run({ ...listing, ...override }));
  assert.equal(database.prepare("SELECT count(*) FROM farmer_listings").pluck().get(), 0);
  insert.run(listing);
  assert.throws(() => insert.run(listing), /UNIQUE constraint failed/);
});

test("SQLite listing creation stores exact approved fields with unique server IDs and timestamps", async (t) => {
  const database = openDatabase(":memory:");
  t.after(() => { database.close(); });
  const services = createSqliteService(database);
  const listings = [];
  for (const quantityKg of [1, 50, 10000]) {
    const before = Date.now();
    const listing = await services.createListing({ ...input, quantityKg, sourceChannel: "whatsapp" });
    assert.ok(listing.id.length > 0);
    assert.equal(new Date(listing.createdAt).toISOString(), listing.createdAt);
    assert.ok(Date.parse(listing.createdAt) >= before && Date.parse(listing.createdAt) <= Date.now());
    assert.deepEqual(listing, { ...input, quantityKg, sourceChannel: "whatsapp", id: listing.id, createdAt: listing.createdAt });
    assert.deepEqual(database.prepare("SELECT * FROM farmer_listings WHERE id = ?").get(listing.id), listing);
    listings.push(listing);
  }
  assert.equal(new Set(listings.map((listing) => listing.id)).size, 3);
  assert.deepEqual(database.prepare("SELECT * FROM farmer_listings ORDER BY rowid").all(), listings);
});

test("invalid listing inputs never create SQLite rows", async (t) => {
  const database = openDatabase(":memory:");
  t.after(() => { database.close(); });
  const services = createSqliteService(database);
  const invalid: unknown[] = [
    null, [], {}, { ...input, quantityKg: 0 }, { ...input, quantityKg: -1 },
    { ...input, quantityKg: 1.5 }, { ...input, quantityKg: 10001 }, { ...input, quantityKg: "50" },
    { ...input, quantityKg: null }, { ...input, cropId: "beans" }, { ...input, countyId: "nairobi" },
    { ...input, sourceChannel: "web" }, { ...input, id: "client-id" }, { ...input, createdAt: "client-time" },
    { cropId: "maize", countyId: "kisumu", quantityKg: 50 },
  ];
  for (const value of invalid) {
    await assert.rejects(services.createListing(value as CreateListingInput), (error: unknown) => {
      assert.ok(error instanceof ValidationError);
      assert.equal(error.code, "VALIDATION_ERROR");
      assert.ok(error.details.length > 0);
      return true;
    });
  }
  assert.equal(database.prepare("SELECT count(*) FROM farmer_listings").pluck().get(), 0);
});

test("listings survive closing and reopening both connection and service", async (t) => {
  const fixture = temporaryDatabase(t);
  const first = fixture.open();
  const listing = await createSqliteService(first).createListing(input);
  first.close();
  const reopened = fixture.open();
  assert.deepEqual(reopened.prepare("SELECT * FROM farmer_listings WHERE id = ?").get(listing.id), listing);
  const second = await createSqliteService(reopened).createListing({ ...input, sourceChannel: "whatsapp" });
  assert.notEqual(second.id, listing.id);
  assert.deepEqual(reopened.prepare("SELECT * FROM farmer_listings ORDER BY rowid").all(), [listing, second]);
});

test("independent connections to the same file share committed listings", async (t) => {
  const fixture = temporaryDatabase(t);
  const first = fixture.open();
  const second = fixture.open();
  const listing = await createSqliteService(first).createListing(input);
  assert.deepEqual(second.prepare("SELECT * FROM farmer_listings WHERE id = ?").get(listing.id), listing);
});

test("SQLite service retains the canonical catalog and synthetic matching behavior", async (t) => {
  const database = openDatabase(":memory:");
  t.after(() => { database.close(); });
  const services = createSqliteService(database);
  assert.deepEqual(await services.getCatalog(), await getCatalog());
  for (const quantityKg of [25, 50, 10000]) {
    const buyers = await services.findBuyerRequests({ cropId: "maize", countyId: "kisumu", quantityKg });
    assert.deepEqual(buyers.map((buyer) => buyer.id), ["buyer-demo-001"]);
    assert.equal(buyers[0].sourceType, "synthetic_demo");
  }
  assert.deepEqual(await services.findBuyerRequests({ cropId: "maize", countyId: "kisumu", quantityKg: 10 }), []);
  await assert.rejects(services.findBuyerRequests({ cropId: "maize", countyId: "kisumu", quantityKg: 0 }), { code: "VALIDATION_ERROR" });
  assert.equal(database.prepare("SELECT count(*) FROM farmer_listings").pluck().get(), 0);
});

test("SQLite service reuses active-only matching and ASCII buyer ordering", async (t) => {
  const database = openDatabase(":memory:");
  t.after(() => { database.close(); });
  const buyer: BuyerRequest = {
    id: "buyer-Z", cropId: "maize", countyId: "kisumu", minQuantityKg: 25,
    displayName: "SYNTHETIC sorting fixture (not a real buyer)", status: "active", sourceType: "synthetic_demo",
  };
  const services = createSqliteService(database, [
    { ...buyer, id: "buyer-a" }, { ...buyer, id: "buyer-inactive", status: "inactive" },
    { ...buyer, id: "buyer-large", minQuantityKg: 51 }, buyer,
  ]);
  const buyers = await services.findBuyerRequests({ cropId: "maize", countyId: "kisumu", quantityKg: 50 });
  assert.deepEqual(buyers.map((result) => result.id), ["buyer-Z", "buyer-a"]);
});

test("database write failures reject and become generic HTTP 500 responses", async (t) => {
  const database = openDatabase(":memory:");
  t.after(() => { database.close(); });
  const services = createSqliteService(database);
  database.pragma("query_only = ON");
  await assert.rejects(services.createListing(input), { code: "SQLITE_READONLY" });
  const response = await request(createApp({ services })).post("/api/v1/listings").send(input).expect(500);
  assert.deepEqual(response.body, {
    error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." },
  });
  assert.equal(database.prepare("SELECT count(*) FROM farmer_listings").pluck().get(), 0);
});

test("a closed connection rejects further listing creation", async () => {
  const database = openDatabase(":memory:");
  const services = createSqliteService(database);
  database.close();
  await assert.rejects(services.createListing(input));
});

test("invalid database paths fail initialization instead of using memory silently", (t) => {
  const fixture = temporaryDatabase(t);
  assert.throws(() => openDatabase(""), /DATABASE_PATH must not be empty/);
  fixture.open().close();
  assert.throws(() => openDatabase(join(fixture.filename, "invalid.db")));
});

test("normal startup persists REST and USSD listings across application restarts and closes connections", { timeout: 10000 }, async (t) => {
  const fixture = temporaryDatabase(t);
  const signals = { int: process.listenerCount("SIGINT"), term: process.listenerCount("SIGTERM") };
  let server = startServer({ port: 0, host: "127.0.0.1", databasePath: fixture.filename });
  let listing: FarmerListing;
  try {
    await once(server, "listening");
    const response = await request(server).post("/api/v1/listings").send(input).expect(201);
    listing = response.body.listing;
    await request(server).get("/health").expect(200, { status: "ok" });
  } finally { await closeServer(server); }
  assert.equal(process.listenerCount("SIGINT"), signals.int);
  assert.equal(process.listenerCount("SIGTERM"), signals.term);
  assert.equal(existsSync(fixture.filename + "-wal"), false);
  const check = fixture.open();
  assert.deepEqual(check.prepare("SELECT * FROM farmer_listings").all(), [listing]);
  check.close();

  server = startServer({ port: 0, host: "127.0.0.1", databasePath: fixture.filename });
  try {
    await once(server, "listening");
    const response = await request(server).post("/webhooks/ussd").type("form")
      .send({ sessionId: "restart-demo", serviceCode: "*123#", phoneNumber: "synthetic", text: "1*1*50" }).expect(200);
    assert.match(response.text, /SYNTHETIC DEMO.*buyer-demo-001/);
  } finally { await closeServer(server); }
  const reopened = fixture.open();
  const saved = reopened.prepare<[], FarmerListing>("SELECT * FROM farmer_listings ORDER BY rowid").all();
  assert.equal(saved.length, 2);
  assert.deepEqual(saved[0], listing);
  assert.notEqual(saved[1].id, listing.id);
  assert.equal(saved[1].sourceChannel, "ussd");
  assert.equal(process.listenerCount("SIGINT"), signals.int);
  assert.equal(process.listenerCount("SIGTERM"), signals.term);
});

test("HTTP listen failures release the database and shutdown listeners", async (t) => {
  const fixture = temporaryDatabase(t);
  const signals = { int: process.listenerCount("SIGINT"), term: process.listenerCount("SIGTERM") };
  const first = startServer({ port: 0, host: "127.0.0.1", databasePath: fixture.filename });
  try {
    await once(first, "listening");
    const address = first.address();
    assert.ok(address && typeof address !== "string");
    const second = startServer({ port: address.port, host: "127.0.0.1", databasePath: fixture.filename });
    const [error] = await once(second, "error");
    assert.equal((error as NodeJS.ErrnoException).code, "EADDRINUSE");
    assert.equal(process.listenerCount("SIGINT"), signals.int + 1);
    assert.equal(process.listenerCount("SIGTERM"), signals.term + 1);
  } finally { await closeServer(first); }
  assert.equal(existsSync(fixture.filename + "-wal"), false);
  assert.equal(process.listenerCount("SIGINT"), signals.int);
  assert.equal(process.listenerCount("SIGTERM"), signals.term);
});

test("listings survive actual Node process restarts and SIGTERM shutdown", { timeout: 10000 }, async (t) => {
  const fixture = temporaryDatabase(t);
  async function createInNewProcess(sourceChannel: "ussd" | "whatsapp"): Promise<FarmerListing> {
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `
      import { startServer } from "./src/server.ts";
      const server = startServer({ port: 0, host: "127.0.0.1" });
      server.once("listening", () => process.send({ port: server.address().port }));
      server.once("close", () => process.disconnect());
    `], {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, DATABASE_PATH: fixture.filename },
      stdio: ["ignore", "ignore", "pipe", "ipc"],
    });
    let stderr = "";
    child.stderr!.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
    const exited = once(child, "exit");
    try {
      const [message] = await Promise.race([
        once(child, "message"),
        exited.then(() => { throw new Error(`Child exited before listening: ${stderr}`); }),
      ]);
      assert.ok(message && typeof message === "object" && "port" in message && typeof message.port === "number");
      const response = await request(`http://127.0.0.1:${message.port}`)
        .post("/api/v1/listings").send({ ...input, sourceChannel }).expect(201);
      return response.body.listing;
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
      const [code] = await exited;
      assert.equal(code, 0, stderr);
    }
  }

  const first = await createInNewProcess("ussd");
  assert.equal(existsSync(fixture.filename + "-wal"), false);
  const check = fixture.open();
  assert.deepEqual(check.prepare("SELECT * FROM farmer_listings").all(), [first]);
  check.close();
  const second = await createInNewProcess("whatsapp");
  assert.notEqual(first.id, second.id);
  assert.deepEqual(fixture.open().prepare("SELECT * FROM farmer_listings ORDER BY rowid").all(), [first, second]);
});

test("REST, USSD and signed WhatsApp records survive reconstruction in an independent Node process", { timeout: 10000 }, async (t) => {
  const fixture = temporaryDatabase(t);
  const database = fixture.open();
  const { application, sendWhatsApp } = webhookHarness(t, createSqliteService(database));
  const rest = await request(application).post("/api/v1/listings").send(input).expect(201);
  assert.match((await callback(application, "1*1*25", "restart-ussd")).text, /buyer-demo-001/);
  await sendWhatsApp("hi", "hi"); await sendWhatsApp("crop", "1"); await sendWhatsApp("county", "1");
  assert.match(await sendWhatsApp("quantity", "10"), /No matching buyer requests/);
  const saved = readListings(database);
  assert.equal(saved.length, 3);
  assert.deepEqual(saved[0], rest.body.listing);
  assert.deepEqual(saved.map((listing) => [listing.sourceChannel, listing.quantityKg]), [["ussd", 50], ["ussd", 25], ["whatsapp", 10]]);
  database.close();

  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `
    import { startServer } from "./src/server.ts";
    import { openDatabase } from "./src/db/database.ts";
    const server = startServer({ port: 0, host: "127.0.0.1" });
    server.once("listening", () => {
      const reader = openDatabase();
      const listings = reader.prepare("SELECT * FROM farmer_listings ORDER BY rowid").all();
      reader.close();
      process.send({ port: server.address().port, listings });
    });
    server.once("close", () => process.disconnect());
  `], {
    cwd: new URL("..", import.meta.url),
    env: {
      ...process.env, DATABASE_PATH: fixture.filename,
      META_ACCESS_TOKEN: "", META_PHONE_NUMBER_ID: "", META_API_VERSION: "", META_VERIFY_TOKEN: "", META_APP_SECRET: "",
    },
    stdio: ["ignore", "ignore", "pipe", "ipc"],
  });
  let stderr = "";
  child.stderr!.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
  const exited = once(child, "close");
  let additional: FarmerListing;
  try {
    const [message] = await withTimeout(Promise.race([
      once(child, "message"),
      exited.then(() => { throw new Error(`Restart process failed: ${stderr}`); }),
    ]), "restarted process");
    assert.deepEqual(message.listings, saved);
    const response = await request(`http://127.0.0.1:${message.port}`).post("/api/v1/listings")
      .send({ ...input, quantityKg: 100 }).timeout({ response: 3000, deadline: 5000 }).expect(201);
    additional = response.body.listing;
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    try {
      const [code, signal] = await withTimeout(exited, "restarted process shutdown");
      assert.equal(code, 0, stderr); assert.equal(signal, null);
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      await exited;
    }
  }
  assert.deepEqual(readListings(fixture.open()), [...saved, additional]);
});

for (const secondSignal of ["SIGTERM", "SIGINT"] as const) {
  test(`SIGTERM followed by ${secondSignal} drains an unfinished request exactly once`, { timeout: 10000 }, async (t) => {
    const fixture = temporaryDatabase(t);
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `
      import { startServer } from "./src/server.ts";
      const server = startServer({ port: 0, host: "127.0.0.1" });
      let closeCalls = 0;
      const originalClose = server.close;
      server.close = function (...args) { closeCalls++; return originalClose.apply(this, args); };
      const sendState = (event) => process.send({
        event, closeCalls,
        termListeners: process.listenerCount("SIGTERM"),
        intListeners: process.listenerCount("SIGINT"),
      });
      server.once("listening", () => process.send({ event: "ready", port: server.address().port }));
      server.once("request", () => process.send({ event: "request-started" }));
      // This observer is removed after the first signal, so it cannot mask a repeated signal's default action.
      process.once("SIGTERM", () => sendState("first-signal"));
      process.on("message", () => setImmediate(() => sendState("state")));
      server.once("close", () => {
        sendState("drained");
        process.disconnect();
      });
    `], {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, DATABASE_PATH: fixture.filename },
      stdio: ["ignore", "ignore", "pipe", "ipc"],
    });
    let stderr = "";
    child.stderr!.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
    const exited = once(child, "close");
    async function waitForMessage(event: string): Promise<Record<string, unknown>> {
      for (;;) {
        const [message] = await Promise.race([
          once(child, "message", { signal: t.signal }),
          exited.then(([code, signal]) => { throw new Error(`Child stopped before ${event}: ${code ?? signal}. ${stderr}`); }),
        ]);
        if (message?.event === event) return message;
      }
    }

    let client: ReturnType<typeof httpRequest> | undefined;
    try {
      const ready = await waitForMessage("ready");
      assert.equal(typeof ready.port, "number");
      const body = JSON.stringify(input);
      client = httpRequest({
        host: "127.0.0.1", port: ready.port as number, path: "/api/v1/listings", method: "POST",
        headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) },
        agent: false,
      });
      const response = new Promise<{ status: number | undefined; body: string }>((resolve, reject) => {
        client!.once("error", reject);
        client!.once("response", (incoming) => {
          let responseBody = "";
          incoming.on("data", (chunk: Buffer) => { responseBody += chunk.toString(); });
          incoming.once("end", () => resolve({ status: incoming.statusCode, body: responseBody }));
          incoming.once("error", reject);
        });
      });
      void response.catch(() => {});
      const admitted = waitForMessage("request-started");
      client.write(body.slice(0, 20));
      await admitted;

      const firstSignal = waitForMessage("first-signal");
      assert.ok(child.kill("SIGTERM"));
      assert.equal((await firstSignal).closeCalls, 1);
      assert.ok(child.kill(secondSignal));
      const state = waitForMessage("state");
      child.send("state");
      assert.deepEqual(await state, { event: "state", closeCalls: 1, termListeners: 1, intListeners: 1 });
      assert.equal(child.exitCode, null);

      const drained = waitForMessage("drained");
      client.end(body.slice(20));
      const result = await response;
      assert.equal(result.status, 201);
      const listing = JSON.parse(result.body).listing;
      assert.deepEqual(await drained, { event: "drained", closeCalls: 1, termListeners: 0, intListeners: 0 });
      const [code, signal] = await exited;
      assert.equal(code, 0, stderr);
      assert.equal(signal, null);
      assert.equal(existsSync(fixture.filename + "-wal"), false);
      assert.deepEqual(fixture.open().prepare("SELECT * FROM farmer_listings").all(), [listing]);
    } finally {
      client?.destroy();
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      await exited;
    }
  });
}
