import { isCountyId, isCropId } from "./catalog.js";
import type {
  BuyerSearchInput,
  CreateListingInput,
  MarketPriceQuery,
  SourceChannel,
  ValidationIssue,
} from "./types.js";

export class ValidationError extends Error {
  readonly code = "VALIDATION_ERROR";
  readonly details: ValidationIssue[];

  constructor(details: ValidationIssue[]) {
    super("Request validation failed.");
    this.name = "ValidationError";
    this.details = details;
  }
}

function validateRecord(input: unknown, fields: readonly string[]): Record<string, unknown> {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError([{ field: "input", message: "Must be an object." }]);
  }

  const record = input as Record<string, unknown>;
  const issues: ValidationIssue[] = [];

  for (const field of fields) {
    if (!Object.hasOwn(record, field) || record[field] === undefined) {
      issues.push({ field, message: "Required field." });
    } else if (record[field] !== null && typeof record[field] === "object") {
      issues.push({ field, message: "Must be a single value." });
    }
  }

  for (const field of Object.keys(record)) {
    if (!fields.includes(field)) {
      issues.push({ field, message: "Unknown field." });
    }
  }

  if (issues.length > 0) {
    throw new ValidationError(issues);
  }

  return record;
}

function validateLocation(record: Record<string, unknown>): MarketPriceQuery {
  const { cropId, countyId } = record;

  if (!isCropId(cropId)) {
    throw new ValidationError([{ field: "cropId", message: "Unknown cropId. Use the catalog." }]);
  }

  if (!isCountyId(countyId)) {
    throw new ValidationError([{ field: "countyId", message: "Unknown countyId. Use the catalog." }]);
  }

  return { cropId, countyId };
}

function validateQuantity(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 10000) {
    throw new ValidationError([
      { field: "quantityKg", message: "Must be an integer from 1 to 10000 kg." },
    ]);
  }

  return value;
}

function validateSourceChannel(value: unknown): SourceChannel {
  if (value !== "ussd" && value !== "whatsapp") {
    throw new ValidationError([
      { field: "sourceChannel", message: "Must be ussd or whatsapp." },
    ]);
  }

  return value;
}

export function validateCreateListingInput(input: unknown): CreateListingInput {
  const record = validateRecord(input, ["cropId", "countyId", "quantityKg", "sourceChannel"]);

  return {
    ...validateLocation(record),
    quantityKg: validateQuantity(record.quantityKg),
    sourceChannel: validateSourceChannel(record.sourceChannel),
  };
}

export function validateBuyerSearchInput(input: unknown): BuyerSearchInput {
  const record = validateRecord(input, ["cropId", "countyId", "quantityKg"]);

  return {
    ...validateLocation(record),
    quantityKg: validateQuantity(record.quantityKg),
  };
}

export function validateMarketPriceQuery(input: unknown): MarketPriceQuery {
  return validateLocation(validateRecord(input, ["cropId", "countyId"]));
}
