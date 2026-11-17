import type Database from "better-sqlite3";
import type { BuyerRequest } from "../domain/types.js";
import { createSyntheticDemoService } from "./synthetic-demo.js";
import type { SharedServices } from "./types.js";

export function createSqliteService(database: Database.Database, buyerRequests?: readonly BuyerRequest[]): SharedServices {
  const insert = database.prepare(`
    INSERT INTO farmer_listings (id, cropId, countyId, quantityKg, sourceChannel, createdAt)
    VALUES (@id, @cropId, @countyId, @quantityKg, @sourceChannel, @createdAt)
  `);
  return createSyntheticDemoService(buyerRequests, (listing) => { insert.run(listing); });
}
