/**
 * routes/health.ts
 *
 * Lightweight health-check endpoint used by load balancers, Docker HEALTHCHECK,
 * and uptime monitors.  Returns 200 OK when the server is ready to serve traffic.
 */

import { Router } from "express";
import type { Request, Response } from "express";
import { db } from "../config/database";

const router = Router();

router.get("/", (_req: Request, res: Response) => {
  // Verify the database is reachable with a trivial query.
  const dbOk = (() => {
    try {
      db.prepare("SELECT 1").get();
      return true;
    } catch {
      return false;
    }
  })();

  const status = dbOk ? "ok" : "degraded";
  res.status(dbOk ? 200 : 503).json({
    status,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.npm_package_version ?? "unknown",
  });
});

export default router;
