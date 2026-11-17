// Local engineering demo only: no provider connection or real buyer data.
import "dotenv/config";
import { startServer } from "../src/server.js";

const server = startServer({ port: 3001, host: "127.0.0.1" });
server.once("listening", () => {
  console.log("Synthetic USSD demo listening on http://127.0.0.1:3001/webhooks/ussd");
});
server.once("error", () => {
  console.error("SokoLink USSD demo server failed to start.");
  process.exitCode = 1;
});
