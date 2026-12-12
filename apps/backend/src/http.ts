import type { ErrorRequestHandler, RequestHandler } from "express";
import { API_MESSAGES, type ApiErrorBody, type ApiErrorCode } from "@bc/contracts";

/** An error with an API code; the error handler turns it into JSON (spec 0003, contracts/api.ts). */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const unauthenticated = (message: string = API_MESSAGES.unauthenticated) => new HttpError(401, "unauthenticated", message);
export const forbidden = (message: string = API_MESSAGES.forbidden) => new HttpError(403, "forbidden", message);
export const notFound = (message: string = API_MESSAGES.notFound) => new HttpError(404, "not_found", message);
export const invalid = (fields: Record<string, string>, message: string = API_MESSAGES.invalid) => new HttpError(422, "invalid", message, fields);
export const conflict = (message: string = API_MESSAGES.conflict) => new HttpError(409, "conflict", message);

const body = (code: ApiErrorCode, message: string, fields?: Record<string, string>): ApiErrorBody => ({ error: { code, message, ...(fields ? { fields } : {}) } });

/** Unknown /api paths answer 404 as JSON. */
export const apiNotFound: RequestHandler = (_req, res) => {
  res.status(404).json(body("not_found", "There's nothing at this address."));
};

/** Only JSON bodies are accepted: no endpoint takes a file (documents stay on the operator's computer). */
export const jsonOnly: RequestHandler = (req, _res, next) => {
  const type = req.headers["content-type"] ?? "";
  const hasBody = Number(req.headers["content-length"] ?? 0) > 0 || req.headers["transfer-encoding"] !== undefined;
  if (hasBody && !type.startsWith("application/json")) return next(new HttpError(415, "invalid", "Only JSON is accepted. Files are never uploaded."));
  next();
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json(body(err.code, err.message, err.fields));
    return;
  }
  // Malformed JSON and oversized bodies from express.json().
  const status = typeof err?.status === "number" ? err.status : 500;
  if (status >= 400 && status < 500) {
    res.status(status).json(body("invalid", "The request couldn't be read."));
    return;
  }
  console.error(err);
  res.status(500).json(body("server_error", "Something went wrong on the server. Try again."));
};
