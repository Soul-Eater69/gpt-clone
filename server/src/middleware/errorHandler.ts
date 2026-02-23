/**
 * middleware/errorHandler.ts
 *
 * Central Express error handler.
 * Must be registered LAST (after all routes) with four parameters.
 * Any route/middleware that calls next(err) will land here.
 */

import type { Request, Response, NextFunction, ErrorRequestHandler } from "express";
import { env } from "../config/env";

export interface AppError extends Error {
  status?: number;
  code?: string;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const errorHandler: ErrorRequestHandler = (
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const status = err.status ?? 500;

  // Never leak stack traces in production.
  const body: Record<string, unknown> = {
    error: {
      message: err.message ?? "Internal Server Error",
      code: err.code ?? "INTERNAL_ERROR",
    },
  };

  if (env.NODE_ENV === "development") {
    body.error = { ...(body.error as object), stack: err.stack };
  }

  res.status(status).json(body);
};

// Convenience factory for creating typed HTTP errors.
export function createError(message: string, status = 500, code?: string): AppError {
  const err = new Error(message) as AppError;
  err.status = status;
  err.code = code;
  return err;
}
