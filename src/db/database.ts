import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";

export function initializeDatabase(database: Database.Database): void {
  database.transaction(() => {
    database.exec(`
      CREATE TABLE IF NOT EXISTS farmer_listings (
        id TEXT PRIMARY KEY NOT NULL CHECK (length(id) > 0),
        cropId TEXT NOT NULL CHECK (cropId = 'maize'),
        countyId TEXT NOT NULL CHECK (countyId = 'kisumu'),
        quantityKg INTEGER NOT NULL CHECK (quantityKg BETWEEN 1 AND 10000),
        sourceChannel TEXT NOT NULL CHECK (sourceChannel IN ('ussd', 'whatsapp')),
        createdAt TEXT NOT NULL CHECK (length(createdAt) > 0)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS idx_farmer_listings_created_at
        ON farmer_listings (createdAt);
    `);
  })();
}

export function openDatabase(databasePath = process.env.DATABASE_PATH ?? "./data/sokolink.db"): Database.Database {
  if (databasePath.trim() === "") throw new Error("DATABASE_PATH must not be empty.");
  const filename = databasePath === ":memory:" ? databasePath : resolve(databasePath);
  if (filename !== ":memory:") mkdirSync(dirname(filename), { recursive: true });

  const database = new Database(filename);
  try {
    database.pragma("journal_mode = WAL");
    database.pragma("synchronous = FULL");
    initializeDatabase(database);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
