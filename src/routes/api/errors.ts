import type { ErrorRequestHandler } from "express";
import { ValidationError } from "../../domain/validation.js";

export const apiErrorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  let validationStatus = 400;
  if (error instanceof Error && "type" in error) {
    switch (error.type) {
      case "entity.too.large":
        validationStatus = 413;
        error = new ValidationError([{ field: "body", message: "Request body is too large." }]);
        break;
      case "charset.unsupported":
        validationStatus = 415;
        error = new ValidationError([{ field: "Content-Type", message: "Unsupported request charset." }]);
        break;
      case "encoding.unsupported":
        validationStatus = 415;
        error = new ValidationError([{ field: "Content-Encoding", message: "Unsupported content encoding." }]);
        break;
    }
  }

  if (error instanceof ValidationError) {
    res.status(validationStatus).json({
      error: { code: error.code, message: error.message, details: error.details },
    });
    return;
  }

  if (error instanceof SyntaxError && "type" in error && error.type === "entity.parse.failed") {
    res.status(400).json({
      error: { code: "INVALID_JSON", message: "Request body must be valid JSON." },
    });
    return;
  }

  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." },
  });
};
