/**
 * routes/auth.ts
 *
 * Authentication routes.
 *
 * Session lifecycle per route:
 *
 *  POST /register
 *    • Creates user in DB
 *    • Sets req.session.userId / username / email
 *    • express-session serialises session → store, sets cookie
 *
 *  POST /login
 *    • Validates credentials
 *    • Calls req.session.regenerate() to prevent session fixation attacks:
 *        - The OLD session ID is invalidated in the store
 *        - A NEW session ID is issued and written to the cookie
 *        - req.session still points to the same in-memory object
 *    • Sets userId, username, email on the new session
 *
 *  POST /logout
 *    • req.session.destroy() removes the session from the store
 *    • Clears the cookie with res.clearCookie()
 *
 *  GET /me
 *    • Returns the authenticated user's session data
 *    • No DB hit — all info lives in the session
 */

import { Router } from "express";
import type { Request, Response, NextFunction } from "express";
import { userService } from "../services/userService";
import { requireAuth } from "../middleware/requireAuth";
import { authLimiter } from "../middleware/rateLimiter";
import type { AuthenticatedRequest } from "../types";

const router = Router();

// ── POST /api/auth/register ─────────────────────────────────────────────────
router.post("/register", authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { username, email, password } = req.body as {
      username?: string;
      email?: string;
      password?: string;
    };

    if (!username || !email || !password) {
      res.status(400).json({ error: { message: "username, email and password are required." } });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({ error: { message: "Password must be at least 8 characters." } });
      return;
    }

    const user = await userService.register(username.trim(), email.toLowerCase().trim(), password);

    // ── Session write ────────────────────────────────────────────────────
    // Persist auth info on the session.  express-session will:
    //   1. Assign a session ID if one doesn't exist yet
    //   2. Serialise the session data to JSON
    //   3. Write it to the store (Redis or MemoryStore)
    //   4. Set the Set-Cookie header on the response
    req.session.userId = user.id;
    req.session.username = user.username;
    req.session.email = user.email;

    // session.save() forces an immediate write.  Normally this happens
    // automatically at the end of the response, but we call it explicitly
    // so we can confirm success before sending the 201.
    req.session.save((err) => {
      if (err) return next(err);

      res.status(201).json({
        user: { id: user.id, username: user.username, email: user.email },
      });
    });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/auth/login ────────────────────────────────────────────────────
router.post("/login", authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };

    if (!email || !password) {
      res.status(400).json({ error: { message: "email and password are required." } });
      return;
    }

    const user = await userService.login(email.toLowerCase().trim(), password);

    // ── Session regeneration ──────────────────────────────────────────────
    // IMPORTANT: call regenerate() before writing new data.
    //
    // Session fixation attack scenario (without regenerate):
    //   1. Attacker loads your login page → gets a session ID
    //   2. Attacker tricks victim into visiting the site with that ID (e.g. via URL param)
    //   3. Victim logs in → same session ID is now authenticated
    //   4. Attacker uses the pre-shared ID to act as the victim
    //
    // regenerate() invalidates the old session ID and creates a fresh one,
    // so any pre-shared ID is useless after login.
    req.session.regenerate((err) => {
      if (err) return next(err);

      // Write to the newly created session
      req.session.userId = user.id;
      req.session.username = user.username;
      req.session.email = user.email;

      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);

        res.json({
          user: { id: user.id, username: user.username, email: user.email },
        });
      });
    });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/auth/logout ───────────────────────────────────────────────────
router.post("/logout", (req: Request, res: Response, next: NextFunction) => {
  // Capture cookie name before destroying the session
  const cookieName = req.app.get("sessionCookieName") as string ?? "gpt.sid";

  req.session.destroy((err) => {
    if (err) return next(err);

    // Clear the cookie on the client.
    // Even though the session is gone from the store, the browser still holds
    // the old cookie.  Without clearCookie the client would send a dead
    // session ID until the cookie naturally expires.
    res.clearCookie(cookieName, { path: "/" });
    res.json({ message: "Logged out successfully." });
  });
});

// ── GET /api/auth/me ────────────────────────────────────────────────────────
router.get("/me", requireAuth, (req: Request, res: Response) => {
  const { userId, username, email } = (req as AuthenticatedRequest).session;

  // The session is the source of truth here — no DB round-trip needed.
  // This endpoint is called on every app load to rehydrate the auth state.
  res.json({
    user: { id: userId, username, email },
    session: {
      // Expose some session metadata for debugging/UI (omit in strict prod builds)
      expiresAt: req.session.cookie.expires,
      maxAge: req.session.cookie.maxAge,
    },
  });
});

export default router;
