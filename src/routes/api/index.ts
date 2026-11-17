import { parse as parseQueryString } from "node:querystring";
import { json, Router, type Request } from "express";
import {
  ValidationError,
  validateBuyerSearchInput,
  validateCreateListingInput,
} from "../../domain/validation.js";
import type { SharedServices } from "../../services/types.js";
import { apiErrorHandler } from "./errors.js";

function rejectGetBody(req: Request): void {
  if (Number(req.headers["content-length"]) > 0 || req.headers["transfer-encoding"] !== undefined) {
    throw new ValidationError([{ field: "body", message: "GET requests must not include a body." }]);
  }
}

function parseApiQuery(req: Request): Record<string, unknown> {
  const queryStart = req.originalUrl.indexOf("?");
  const rawQuery = queryStart === -1 ? "" : req.originalUrl.slice(queryStart + 1);
  // Disable silent truncation so empty separators cannot hide later parameters.
  return parseQueryString(rawQuery, undefined, undefined, { maxKeys: 0 });
}

function rejectQueryFields(req: Request): void {
  const details = Object.keys(parseApiQuery(req)).map((field) => ({ field, message: "Unknown field." }));
  if (details.length > 0) throw new ValidationError(details);
}

export function apiRouter(services: SharedServices): Router {
  const router = Router();

  router.get("/catalog", async (req, res) => {
    rejectGetBody(req);
    rejectQueryFields(req);
    const { crops, counties } = await services.getCatalog();
    res.json({ crops, counties, dataMode: "demo" });
  });

  router.post("/listings", json({ strict: false }), async (req, res) => {
    rejectQueryFields(req);
    const input = validateCreateListingInput(req.body);
    const listing = await services.createListing(input);
    res.status(201).json({ listing, dataMode: "demo" });
  });

  router.get("/buyer-requests", async (req, res) => {
    rejectGetBody(req);
    const query = parseApiQuery(req);
    const quantity = query.quantityKg;
    if (typeof quantity === "string" && quantity.length > 0 && !/[^0-9]/.test(quantity)) {
      query.quantityKg = Number(quantity);
    }
    const input = validateBuyerSearchInput(query);
    const requests = await services.findBuyerRequests(input);
    res.json({ requests, dataMode: "demo" });
  });

  router.use((_req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "API route not found." } });
  });
  router.use(apiErrorHandler);
  return router;
}
