/**
 * app.ts
 *
 * Creates and configures the Express application.
 * Separated from index.ts so it can be imported by tests without
 * starting the HTTP server.
 *
 * Middleware order matters in Express — each layer is applied in registration order:
 *
 *   1. Helmet          — sets secure HTTP headers
 *   2. CORS            — cross-origin handling (must be before session/routes)
 *   3. Morgan          — request logger
 *   4. JSON body parser
 *   5. Session         — parses the session cookie and populates req.session
 *   6. Rate limiter
 *   7. Routes
 *   8. Error handler   — must be last, with four parameters
 */

import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import { env } from "./config/env";
import { getSessionMiddleware } from "./config/session";
import { apiLimiter } from "./middleware/rateLimiter";
import { errorHandler } from "./middleware/errorHandler";
import authRouter from "./routes/auth";
import conversationsRouter from "./routes/conversations";
import healthRouter from "./routes/health";

export function createApp() {
  const app = express();

  // ── Security headers ──────────────────────────────────────────────────────
  app.use(
    helmet({
      contentSecurityPolicy: env.NODE_ENV === "production",
      crossOriginEmbedderPolicy: env.NODE_ENV === "production",
    })
  );

  // ── CORS ──────────────────────────────────────────────────────────────────
  // credentials: true is required so the browser includes the session cookie
  // in cross-origin requests (e.g. Next.js on :3000 → Express on :4000).
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );

  // ── Logging ───────────────────────────────────────────────────────────────
  app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

  // ── Body parsing ──────────────────────────────────────────────────────────
  app.use(express.json({ limit: "10kb" }));
  app.use(express.urlencoded({ extended: true, limit: "10kb" }));

  // ── Session ───────────────────────────────────────────────────────────────
  // Register the session middleware here for HTTP routes.
  // The SAME middleware instance is also applied to Socket.io connections
  // in socketServer.ts — that's what lets both sides share session data.
  app.use(getSessionMiddleware());

  // Expose cookie name to routes (used in logout to clearCookie)
  app.set("sessionCookieName", "gpt.sid");

  // ── Rate limiting ─────────────────────────────────────────────────────────
  app.use("/api/", apiLimiter);

  // ── Routes ────────────────────────────────────────────────────────────────
  app.use("/api/health", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/conversations", conversationsRouter);

  // ── 404 handler ───────────────────────────────────────────────────────────
  app.use((_req, res) => {
    res.status(404).json({ error: { message: "Route not found.", code: "NOT_FOUND" } });
  });

  // ── Central error handler ─────────────────────────────────────────────────
  // Must be registered last.  Express detects the 4-parameter signature.
  app.use(errorHandler);

  return app;
}
