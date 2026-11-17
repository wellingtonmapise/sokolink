// Local engineering demo only: no provider connection or real buyer data.
import { app } from "../src/app.js";

app.listen(3001, "127.0.0.1", () => {
  console.log("Synthetic USSD demo listening on http://127.0.0.1:3001/webhooks/ussd");
});
