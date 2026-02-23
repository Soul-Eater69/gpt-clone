/**
 * config/session.ts
 *
 * ┌─────────────────────────────────────────────────────────────────────────┐
 * │  HOW SESSIONS WORK — end-to-end flow                                    │
 * │                                                                         │
 * │  1. First request (no cookie)                                           │
 * │     • express-session generates a unique session ID (sid).             │
 * │     • It signs the sid with SESSION_SECRET → "s:<sid>.<signature>".    │
 * │     • The signed sid is written into Set-Cookie: gpt.sid=...           │
 * │     • An empty session object is created in the store (lazy on         │
 * │       saveUninitialized: false — only saved when you write to it).      │
 * │                                                                         │
 * │  2. Login (POST /api/auth/login)                                        │
 * │     • We write: req.session.userId = user.id                           │
 * │     • express-session serialises the session data as JSON and writes   │
 * │       it to the store under key "sess:<sid>".                           │
 * │     • Redis TTL = cookie.maxAge (7 days).                               │
 * │                                                                         │
 * │  3. Subsequent requests                                                 │
 * │     • Browser sends Cookie: gpt.sid=s:<sid>.<sig>                      │
 * │     • Middleware verifies the HMAC signature.                           │
 * │     • Reads JSON from store key "sess:<sid>".                           │
 * │     • Deserialises → req.session (fully typed thanks to our            │
 * │       SessionData augmentation in types/index.ts).                      │
 * │                                                                         │
 * │  4. Socket.io connections                                               │
 * │     • Socket.io upgrade request carries the same cookie.               │
 * │     • We wrap this exact middleware and apply it to socket.request.    │
 * │     • After the middleware runs, socket.request.session is populated   │
 * │       with the same data as any HTTP request.                           │
 * │     • This means ONE session object is shared between all HTTP         │
 * │       requests AND Socket.io events from the same browser tab.         │
 * │                                                                         │
 * │  5. Logout (POST /api/auth/logout)                                      │
 * │     • req.session.destroy() removes the record from the store.         │
 * │     • The server responds with Set-Cookie that expires the cookie.      │
 * │     • Any subsequent request with that sid will find nothing in the     │
 * │       store and create a fresh, empty session.                          │
 * └─────────────────────────────────────────────────────────────────────────┘
 *
 * Store selection:
 *   REDIS_URL set  →  RedisStore  (recommended for production / multi-node)
 *   REDIS_URL unset →  MemoryStore  (dev-only, not shared across processes)
 */

import session from "express-session";
import RedisStore from "connect-redis";
import Redis from "ioredis";
import { env } from "./env";

// ---------------------------------------------------------------------------
// Optional Redis connection
// ---------------------------------------------------------------------------
let redisClient: Redis | null = null;

if (env.REDIS_URL) {
  redisClient = new Redis(env.REDIS_URL, {
    // Retry strategy with exponential backoff — keeps the app alive if Redis
    // is momentarily unavailable during a rolling restart.
    retryStrategy: (times) => Math.min(times * 200, 5000),
    lazyConnect: true,
  });

  redisClient.on("connect", () => console.log("[Redis] Connected."));
  redisClient.on("error", (err) => console.error("[Redis] Error:", err));
}

// ---------------------------------------------------------------------------
// Session middleware factory
// ---------------------------------------------------------------------------
// We export a **factory** rather than the middleware instance directly so that
// the same function can be called in app.ts (HTTP) and socketServer.ts (WS)
// and return the IDENTICAL middleware instance — which is required because
// express-session keeps an internal Map of active sessions for MemoryStore.
let _sessionMiddleware: ReturnType<typeof session> | null = null;

export function getSessionMiddleware(): ReturnType<typeof session> {
  if (_sessionMiddleware) return _sessionMiddleware;

  // ── Choose the store ───────────────────────────────────────────────────
  const store = redisClient
    ? new RedisStore({
        client: redisClient,
        prefix: "gpt:sess:", // All session keys in Redis look like gpt:sess:<sid>
        ttl: 7 * 24 * 60 * 60, // 7 days in seconds
      })
    : new session.MemoryStore(); // Falls back to in-process memory

  if (!redisClient) {
    console.warn(
      "[Session] ⚠ Using MemoryStore — sessions will NOT persist across " +
        "server restarts and are NOT shared across multiple processes.\n" +
        "        Set REDIS_URL in .env for production use."
    );
  }

  // ── Session configuration ──────────────────────────────────────────────
  _sessionMiddleware = session({
    store,

    // secret:
    //   Used to sign the session ID cookie via HMAC-SHA256.
    //   The cookie only contains the *signed* session ID — never the session data.
    //   Rotate this value periodically; all current sessions will be invalidated.
    secret: env.SESSION_SECRET,

    // resave: false
    //   Do NOT re-save the session on every request if nothing changed.
    //   Prevents thundering-herd writes and "last-write wins" race conditions
    //   when multiple requests arrive simultaneously.
    resave: false,

    // saveUninitialized: false
    //   Do NOT persist a session until something is actually stored in it
    //   (i.e. until after a successful login).
    //   Saves store space and prevents CSRF from pre-creating sessions.
    saveUninitialized: false,

    // rolling: true
    //   Reset the cookie expiry on every response.
    //   A user who is actively chatting will never be logged out.
    rolling: true,

    name: "gpt.sid", // Custom cookie name — avoids leaking the framework name.

    cookie: {
      // httpOnly: true  — The cookie is NOT accessible via document.cookie.
      //                   This is your primary XSS mitigation for sessions.
      httpOnly: true,

      // secure: true  — Cookie is ONLY sent over HTTPS.
      //                 Must be true in production; false lets localhost work.
      secure: env.NODE_ENV === "production",

      // sameSite: 'lax'  — Cookie is sent on top-level navigation (GET) but
      //                     NOT on cross-origin sub-resource requests.
      //                     Provides CSRF protection without breaking normal flow.
      sameSite: "lax",

      // maxAge: 7 days in milliseconds
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  });

  return _sessionMiddleware;
}
