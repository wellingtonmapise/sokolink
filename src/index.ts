import "dotenv/config";
import { startServer } from "./server.js";

const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

const server = startServer({ port });
server.once("listening", () => {
  console.log(`SokoLink listening on http://localhost:${port}`);
});
server.once("error", () => {
  console.error("SokoLink HTTP server failed to start.");
  process.exitCode = 1;
});
