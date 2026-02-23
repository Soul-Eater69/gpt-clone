/**
 * middleware/rateLimiter.ts
 *
 * IP-based rate limiting for public endpoints.
 * Tighter limits are applied to auth routes to slow brute-force attacks.
 */

import rateLimit from "express-rate-limit";
import { env } from "../config/env";

/** General API rate limiter — 60 requests / minute per IP */
export const apiLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX,
  standardHeaders: true,  // Return `RateLimit-*` headers
  legacyHeaders: false,
  message: { error: { message: "Too many requests, please slow down.", code: "RATE_LIMITED" } },
});

/** Stricter limiter for auth endpoints — 10 attempts / 15 minutes per IP */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: "Too many login attempts. Try again later.", code: "RATE_LIMITED" } },
});
