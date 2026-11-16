import assert from "node:assert/strict";
import { test } from "node:test";
import type { ValidationIssue } from "../src/domain/types.js";
import {
  ValidationError,
  validateBuyerSearchInput,
  validateCreateListingInput,
  validateMarketPriceQuery,
} from "../src/domain/validation.js";

const listing = {
  cropId: "maize",
  countyId: "kisumu",
  quantityKg: 50,
  sourceChannel: "ussd",
};
const search = { cropId: "maize", countyId: "kisumu", quantityKg: 50 };
const priceQuery = { cropId: "maize", countyId: "kisumu" };

const validators: {
  name: string;
  validate: (input: unknown) => unknown;
  validInput: Record<string, unknown>;
}[] = [
  { name: "listing", validate: validateCreateListingInput, validInput: listing },
  { name: "buyer search", validate: validateBuyerSearchInput, validInput: search },
  { name: "market price query", validate: validateMarketPriceQuery, validInput: priceQuery },
];

function expectValidationError(run: () => unknown, expected?: ValidationIssue[]): void {
  assert.throws(run, (error: unknown) => {
    assert.ok(error instanceof ValidationError);
    assert.ok(error instanceof Error);
    assert.equal(error.name, "ValidationError");
    assert.equal(error.code, "VALIDATION_ERROR");
    assert.equal(error.message, "Request validation failed.");
    assert.ok(error.details.length > 0);
    for (const issue of error.details) {
      assert.equal(typeof issue.field, "string");
      assert.equal(typeof issue.message, "string");
    }
    if (expected) {
      assert.deepEqual(error.details, expected);
    }
    return true;
  });
}

test("listing validation accepts both approved source channels", () => {
  for (const sourceChannel of ["ussd", "whatsapp"]) {
    const input = { ...listing, sourceChannel };
    assert.deepEqual(validateCreateListingInput(input), input);
  }
});

test("buyer search validation accepts valid domain input", () => {
  assert.deepEqual(validateBuyerSearchInput(search), search);
});

test("market price validation accepts the approved catalog pair", () => {
  assert.deepEqual(validateMarketPriceQuery(priceQuery), priceQuery);
});

for (const quantityKg of [1, 10, 10000]) {
  test(`listing and search accept ${quantityKg} kg`, () => {
    const listingInput = { ...listing, quantityKg };
    const searchInput = { ...search, quantityKg };
    assert.deepEqual(validateCreateListingInput(listingInput), listingInput);
    assert.deepEqual(validateBuyerSearchInput(searchInput), searchInput);
  });
}

const invalidQuantities: { name: string; value: unknown }[] = [
  { name: "zero", value: 0 },
  { name: "negative", value: -1 },
  { name: "fractional", value: 1.5 },
  { name: "above cap", value: 10001 },
  { name: "NaN", value: NaN },
  { name: "positive infinity", value: Infinity },
  { name: "negative infinity", value: -Infinity },
  { name: "numeric string", value: "50" },
  { name: "partial number", value: "50kg" },
  { name: "exponent string", value: "1e2" },
  { name: "decimal string", value: "1.0" },
  { name: "empty string", value: "" },
  { name: "boolean", value: true },
  { name: "null", value: null },
  { name: "bigint", value: 50n },
];

for (const { name, value } of invalidQuantities) {
  test(`listing and search reject ${name} quantity`, () => {
    const expected = [{ field: "quantityKg", message: "Must be an integer from 1 to 10000 kg." }];
    expectValidationError(() => validateCreateListingInput({ ...listing, quantityKg: value }), expected);
    expectValidationError(() => validateBuyerSearchInput({ ...search, quantityKg: value }), expected);
  });
}

for (const { name, validate, validInput } of validators) {
  test(`${name} rejects unknown crop and county IDs with contract details`, () => {
    expectValidationError(() => validate({ ...validInput, cropId: "beans" }), [
      { field: "cropId", message: "Unknown cropId. Use the catalog." },
    ]);
    expectValidationError(() => validate({ ...validInput, countyId: "nairobi" }), [
      { field: "countyId", message: "Unknown countyId. Use the catalog." },
    ]);
  });

  test(`${name} does not normalize labels, whitespace, or case into IDs`, () => {
    for (const [field, value] of [
      ["cropId", "Dry maize"],
      ["cropId", "Maize"],
      ["cropId", " maize"],
      ["countyId", "Kisumu County"],
      ["countyId", "KISUMU"],
      ["countyId", "kisumu "],
    ]) {
      expectValidationError(() => validate({ ...validInput, [field]: value }));
    }
  });

  test(`${name} rejects malformed input containers`, () => {
    for (const input of [undefined, null, [], [validInput], "{}", 50, true]) {
      expectValidationError(() => validate(input), [
        { field: "input", message: "Must be an object." },
      ]);
    }
  });

  test(`${name} reports every missing required field`, () => {
    expectValidationError(() => validate({}), Object.keys(validInput).map((field) => ({
      field,
      message: "Required field.",
    })));
    for (const field of Object.keys(validInput)) {
      const input = { ...validInput };
      delete input[field];
      expectValidationError(() => validate(input), [{ field, message: "Required field." }]);
      expectValidationError(() => validate({ ...validInput, [field]: undefined }), [
        { field, message: "Required field." },
      ]);
    }
  });

  test(`${name} requires own fields rather than inherited values`, () => {
    expectValidationError(() => validate(Object.create(validInput)), Object.keys(validInput).map((field) => ({
      field,
      message: "Required field.",
    })));
  });

  test(`${name} rejects extra fields, including client IDs and timestamps`, () => {
    for (const field of ["id", "createdAt", "phoneNumber", "unexpected"]) {
      expectValidationError(() => validate({ ...validInput, [field]: "not-accepted" }), [
        { field, message: "Unknown field." },
      ]);
    }
  });

  test(`${name} rejects nulls and incorrect scalar types`, () => {
    for (const field of Object.keys(validInput)) {
      for (const value of [null, false]) {
        expectValidationError(() => validate({ ...validInput, [field]: value }));
      }
    }
    expectValidationError(() => validate({ ...validInput, cropId: 1 }));
    expectValidationError(() => validate({ ...validInput, countyId: 1 }));
  });

  test(`${name} rejects arrays, repeated values, and objects in scalar fields`, () => {
    for (const field of Object.keys(validInput)) {
      for (const value of [[], [validInput[field]], [validInput[field], validInput[field]], {}]) {
        expectValidationError(() => validate({ ...validInput, [field]: value }), [
          { field, message: "Must be a single value." },
        ]);
      }
    }
  });
}

test("listing validation rejects invalid source channels", () => {
  for (const sourceChannel of ["sms", "USSD", "WhatsApp", "", 1]) {
    expectValidationError(() => validateCreateListingInput({ ...listing, sourceChannel }), [
      { field: "sourceChannel", message: "Must be ussd or whatsapp." },
    ]);
  }
});

test("market price queries do not accept a quantity field", () => {
  expectValidationError(() => validateMarketPriceQuery({ ...priceQuery, quantityKg: 50 }), [
    { field: "quantityKg", message: "Unknown field." },
  ]);
});
