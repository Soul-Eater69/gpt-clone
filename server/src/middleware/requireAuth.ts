/**
 * middleware/requireAuth.ts
 *
 * Guards routes that require an authenticated session.
 *
 * How it fits into the session flow:
 *   1. getSessionMiddleware() has already run (registered in app.ts before routes).
 *   2. req.session is populated from the store.
 *   3. We simply check whether req.session.userId exists and is non-empty.
 *   4. If not → 401.  If yes → pass through to the route handler.
 *
 * Because this check is synchronous, it adds zero latency to authenticated requests.
 */

import type { Request, Response, NextFunction } from "express";
import { createError } from "./errorHandler";

export function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.session?.userId) {
    return next(createError("Authentication required.", 401, "UNAUTHENTICATED"));
  }
  next();
}
