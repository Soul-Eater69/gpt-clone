/**
 * routes/conversations.ts
 *
 * REST endpoints for managing conversations and fetching message history.
 * All routes require an authenticated session (via requireAuth middleware).
 *
 * The user ID is read from the session — never from a query/body parameter —
 * so users can only ever access their own data.
 */

import { Router } from "express";
import type { Request, Response, NextFunction } from "express";
import { conversationService } from "../services/conversationService";
import { requireAuth } from "../middleware/requireAuth";
import type { AuthenticatedRequest } from "../types";
import { env } from "../config/env";

const router = Router();

// Apply requireAuth to all routes in this file
router.use(requireAuth);

// ── GET /api/conversations ──────────────────────────────────────────────────
router.get("/", (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId } = (req as AuthenticatedRequest).session;
    const conversations = conversationService.list(userId);
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/conversations ─────────────────────────────────────────────────
router.post("/", (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId } = (req as AuthenticatedRequest).session;
    const model = (req.body as { model?: string }).model ?? env.OPENAI_DEFAULT_MODEL;
    const conversation = conversationService.create(userId, model);
    res.status(201).json({ conversation });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/conversations/:id ──────────────────────────────────────────────
router.get("/:id", (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId } = (req as AuthenticatedRequest).session;
    const conversation = conversationService.get(req.params.id, userId);
    const messages = conversationService.getMessages(req.params.id);
    res.json({ conversation, messages });
  } catch (err) {
    next(err);
  }
});

// ── DELETE /api/conversations/:id ───────────────────────────────────────────
router.delete("/:id", (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId } = (req as AuthenticatedRequest).session;
    conversationService.delete(req.params.id, userId);
    res.json({ message: "Conversation deleted." });
  } catch (err) {
    next(err);
  }
});

export default router;
