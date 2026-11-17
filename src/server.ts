import type { Server } from "node:http";
import { createApp } from "./app.js";
import { openDatabase } from "./db/database.js";
import { createSqliteService } from "./services/sqlite.js";

export function startServer(options: { port: number; host?: string; databasePath?: string }): Server {
  const database = openDatabase(options.databasePath);
  try {
    const services = createSqliteService(database);
    const app = createApp({ services });
    const server = options.host === undefined
      ? app.listen(options.port)
      : app.listen(options.port, options.host);

    let shuttingDown = false;
    const shutdown = () => {
      if (shuttingDown) return;
      shuttingDown = true;
      server.close();
    };
    const cleanup = () => {
      process.off("SIGINT", shutdown);
      process.off("SIGTERM", shutdown);
      if (database.open) database.close();
    };
    server.once("close", cleanup);
    server.once("error", cleanup);
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
    return server;
  } catch (error) {
    database.close();
    throw error;
  }
}
