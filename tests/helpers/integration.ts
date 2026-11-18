import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import type Database from "better-sqlite3";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { openDatabase } from "../../src/db/database.js";
import type { FarmerListing } from "../../src/domain/types.js";
import type { SharedServices } from "../../src/services/types.js";

export function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

export function temporaryDatabase(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), "sokolink-integration-"));
  const filename = join(directory, "nested", "demo.db");
  const connections: Database.Database[] = [];
  t.after(() => {
    for (const database of connections) if (database.open) database.close();
    rmSync(directory, { recursive: true, force: true });
  });
  return {
    filename,
    open() {
      const database = openDatabase(filename);
      connections.push(database);
      return database;
    },
  };
}

export function readListings(database: Database.Database): FarmerListing[] {
  return database.prepare<[], FarmerListing>("SELECT * FROM farmer_listings ORDER BY rowid").all();
}

export async function withTimeout<T>(operation: Promise<T>, label: string, milliseconds = 3000): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`Timed out waiting for ${label}.`)), milliseconds);
      }),
    ]);
  } finally { clearTimeout(timer); }
}

export function callback(application: ReturnType<typeof createApp> | Server, text: string, sessionId = "integration-session") {
  return request(application)
    .post("/webhooks/ussd")
    .type("form")
    .send({ sessionId, serviceCode: "*123#", phoneNumber: "synthetic-integration-phone", text })
    .timeout({ response: 3000, deadline: 5000 })
    .expect(200)
    .expect("Content-Type", /^text\/plain/);
}

export function webhookHarness(t: TestContext, services?: SharedServices) {
  const secret = "integration-test-secret";
  const queued = new Map<string, string[]>();
  const waiters = new Map<string, ReturnType<typeof deferred<string>>[]>();
  const sent: { to: string; body: string }[] = [];
  const defaultSender = "synthetic-integration-sender";
  const application = createApp({
    services,
    verifyToken: "integration-test-token",
    appSecret: secret,
    sender: {
      async sendText(to, body) {
        sent.push({ to, body });
        const waiter = waiters.get(to)?.shift();
        if (waiter) waiter.resolve(body);
        else queued.set(to, [...(queued.get(to) ?? []), body]);
      },
    },
  });
  t.after(() => {
    for (const pending of waiters.values()) {
      for (const waiter of pending) waiter.reject(new Error("WhatsApp test harness closed."));
    }
    waiters.clear();
    queued.clear();
  });

  async function nextReply(sender = defaultSender, milliseconds = 3000): Promise<string> {
    const body = queued.get(sender)?.shift();
    if (body !== undefined) return body;
    const waiter = deferred<string>();
    const pending = waiters.get(sender) ?? [];
    pending.push(waiter);
    waiters.set(sender, pending);
    try { return await withTimeout(waiter.promise, `WhatsApp reply to ${sender}`, milliseconds); }
    finally {
      const index = pending.indexOf(waiter);
      if (index >= 0) pending.splice(index, 1);
    }
  }

  async function postWhatsApp(id: string, text: string, sender = defaultSender): Promise<void> {
    const body = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [{ changes: [{ value: { messages: [{ id, from: sender, type: "text", text: { body: text } }] } }] }],
    });
    const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
    await request(application)
      .post("/webhooks/whatsapp")
      .set("Content-Type", "application/json")
      .set("X-Hub-Signature-256", signature)
      .send(body)
      .timeout({ response: 3000, deadline: 5000 })
      .expect(200);
  }

  async function sendWhatsApp(id: string, text: string, sender = defaultSender): Promise<string> {
    await postWhatsApp(id, text, sender);
    return nextReply(sender);
  }

  return { application, sendWhatsApp, postWhatsApp, nextReply, sent };
}
