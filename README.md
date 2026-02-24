# GPT Clone

A production-ready, full-stack ChatGPT-style application built with **Next.js 14**, **Express**, **Socket.io**, and **session-based authentication**.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Tech Stack](#tech-stack)
3. [Project Structure](#project-structure)
4. [How Sessions Work — Deep Dive](#how-sessions-work--deep-dive)
5. [Socket.io + Session Integration](#socketio--session-integration)
6. [Streaming Chat Flow](#streaming-chat-flow)
7. [API Reference](#api-reference)
8. [WebSocket Events](#websocket-events)
9. [Database Schema](#database-schema)
10. [Getting Started](#getting-started)
11. [Environment Variables](#environment-variables)
12. [Docker Deep Dive](#docker-deep-dive)
13. [Security Decisions](#security-decisions)
14. [Scalability Notes](#scalability-notes)
15. [Deployment](#deployment)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                     Browser                             │
│                                                         │
│  Next.js 14 (port 3000)                                 │
│  ┌────────────────┐   ┌─────────────────────────────┐  │
│  │  HTTP requests │   │  WebSocket (Socket.io)       │  │
│  │  /api/*        │   │  ws://localhost:4000         │  │
│  │  (via rewrite) │   │  carries gpt.sid cookie     │  │
│  └───────┬────────┘   └────────────┬────────────────┘  │
└──────────┼─────────────────────────┼────────────────────┘
           │ HTTP                    │ WS upgrade
           ▼                         ▼
┌─────────────────────────────────────────────────────────┐
│               Express + Socket.io (port 4000)           │
│                                                         │
│  ┌────────────────────────────────────────────────┐     │
│  │  Session middleware (express-session)          │     │
│  │  ├─ Reads "gpt.sid" cookie                    │     │
│  │  ├─ Verifies HMAC signature                   │     │
│  │  └─ Loads session from Redis/MemoryStore       │     │
│  └────────────────────────────────────────────────┘     │
│                                                         │
│  HTTP Routes          WebSocket Handlers                │
│  ├─ POST /auth/login  ├─ chat:send                     │
│  ├─ POST /auth/logout ├─ conversation:create           │
│  ├─ GET  /auth/me     └─ conversation:delete           │
│  └─ GET  /conversations                                 │
│                                                         │
│  Services                                               │
│  ├─ userService       (bcrypt, SQLite)                  │
│  ├─ conversationService (SQLite)                        │
│  └─ openaiService     (streaming completions)           │
└──────────────────────┬──────────────────────────────────┘
                       │
          ┌────────────┼────────────┐
          ▼            ▼            ▼
      ┌────────┐  ┌────────┐  ┌──────────┐
      │ SQLite │  │ Redis  │  │  OpenAI  │
      │ (data) │  │(sessions)│ │   API   │
      └────────┘  └────────┘  └──────────┘
```

---

## Tech Stack

| Layer      | Technology               | Why                                              |
|------------|--------------------------|--------------------------------------------------|
| Frontend   | Next.js 14 (App Router)  | SSR, file-based routing, React 18                |
| Styling    | Tailwind CSS             | Utility-first, dark mode, responsive             |
| Backend    | Express 4                | Mature, minimal, vast ecosystem                  |
| Real-time  | Socket.io 4              | Fallback transport, rooms, namespaces            |
| Sessions   | express-session          | Cookie-based, pluggable stores                   |
| Session store | Redis (ioredis)       | Persistent, TTL-aware, shared across nodes       |
| Database   | SQLite (better-sqlite3)  | Zero-dependency, fast, synchronous API           |
| Auth       | bcrypt + sessions        | Secure password hashing, stateful sessions       |
| AI         | OpenAI Node SDK          | Streaming chat completions                       |
| Language   | TypeScript (strict)      | Type safety across the full stack                |

---

## Project Structure

```
gpt-clone/
├── server/                       # Express + Socket.io backend
│   ├── src/
│   │   ├── index.ts              # Entry point — bootstraps everything
│   │   ├── app.ts                # Express app factory
│   │   ├── config/
│   │   │   ├── env.ts            # Validates & exports environment variables
│   │   │   ├── session.ts        # ★ Session middleware factory (key file)
│   │   │   └── database.ts       # SQLite connection + schema
│   │   ├── middleware/
│   │   │   ├── requireAuth.ts    # Session guard for protected routes
│   │   │   ├── rateLimiter.ts    # express-rate-limit configurations
│   │   │   └── errorHandler.ts   # Central error handling
│   │   ├── routes/
│   │   │   ├── auth.ts           # ★ Login / register / logout / me
│   │   │   ├── conversations.ts  # REST CRUD for conversations
│   │   │   └── health.ts         # Health check endpoint
│   │   ├── services/
│   │   │   ├── userService.ts    # User CRUD + bcrypt
│   │   │   ├── conversationService.ts  # Conversation + message CRUD
│   │   │   └── openaiService.ts  # Streaming completions + title gen
│   │   ├── socket/
│   │   │   ├── socketServer.ts   # ★ Socket.io + session bridge
│   │   │   └── handlers/
│   │   │       └── chatHandler.ts  # Real-time chat events
│   │   └── types/
│   │       └── index.ts          # ★ SessionData augmentation + all types
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
│
├── client/                       # Next.js 14 frontend
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx        # Root layout with AuthProvider
│   │   │   ├── page.tsx          # Main chat page (auth-gated)
│   │   │   ├── login/page.tsx    # Login form
│   │   │   └── register/page.tsx # Registration form
│   │   ├── components/Chat/
│   │   │   ├── ChatWindow.tsx    # Message list + streaming display
│   │   │   ├── MessageBubble.tsx # Individual message with Markdown
│   │   │   ├── MessageInput.tsx  # Auto-resizing textarea
│   │   │   └── ConversationSidebar.tsx  # Conversation list
│   │   ├── context/
│   │   │   └── AuthContext.tsx   # ★ Session hydration + auth state
│   │   ├── hooks/
│   │   │   ├── useSocket.ts      # Socket.io connection state
│   │   │   └── useChat.ts        # ★ All chat state + socket events
│   │   ├── lib/
│   │   │   ├── api.ts            # Axios client + API helpers
│   │   │   └── socket.ts         # Socket.io singleton
│   │   └── types/index.ts        # Shared types
│   ├── Dockerfile
│   ├── next.config.js
│   ├── package.json
│   └── tailwind.config.ts
│
├── .env.example                  # Template for server/.env
├── .gitignore
├── docker-compose.yml
└── README.md                     # This file
```

Files marked ★ are the most important to understand the architecture.

---

## How Sessions Work — Deep Dive

### What is a session?

An HTTP session is a mechanism to persist state across multiple stateless HTTP requests from the same client. Sessions are needed because HTTP has no memory — each request is independent.

### The Cookie

When a user logs in, the server responds with:
```
Set-Cookie: gpt.sid=s%3A<signed-session-id>; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800
```

Breaking this down:
- `gpt.sid` — custom cookie name (configured in `session.ts`)
- `s%3A` — prefix used by `express-session` to indicate a signed value
- `<signed-session-id>` — `<sessionId>.<HMAC-SHA256(sessionId, SESSION_SECRET)>`
- `HttpOnly` — JS **cannot** read this cookie (`document.cookie` won't show it)
- `SameSite=Lax` — cookie is only sent on same-site requests and top-level navigations
- `Max-Age=604800` — 7 days in seconds

**The cookie only contains the session ID — NEVER the session data.**

### The Store

The actual session data lives in the store (Redis or MemoryStore):

```
Redis key:   gpt:sess:<sessionId>
Redis value: {"userId":"abc-123","username":"alice","email":"alice@example.com","cookie":{"expires":"...","maxAge":...}}
Redis TTL:   604800 seconds
```

### Per-Request Session Flow

```
Browser                    Express middleware               Redis
  │                              │                            │
  │  GET /api/auth/me            │                            │
  │  Cookie: gpt.sid=s:<id>.<sig>│                            │
  │──────────────────────────────▶│                            │
  │                              │  1. Parse cookie           │
  │                              │  2. Verify HMAC signature  │
  │                              │  3. GET gpt:sess:<id>      │
  │                              │────────────────────────────▶│
  │                              │                            │
  │                              │◀────────────────────────────│
  │                              │  4. Deserialise JSON        │
  │                              │  5. Attach to req.session   │
  │                              │                            │
  │                              │  Route handler runs:        │
  │                              │  req.session.userId = "abc-123"
  │                              │                            │
  │◀──────────────────────────────│                            │
  │  200 { user: {...} }         │                            │
```

### Session Lifecycle in Code

```
POST /api/auth/register or /api/auth/login
  └─ userService.login(email, password)
  └─ req.session.regenerate()          ← prevents session fixation
  └─ req.session.userId = user.id
  └─ req.session.username = user.username
  └─ req.session.save()                ← writes to Redis immediately
  └─ res.json({ user })                ← browser stores the cookie

Every subsequent request
  └─ session middleware reads cookie
  └─ fetches session from Redis
  └─ req.session.userId is available
  └─ rolling:true extends the TTL on every response

POST /api/auth/logout
  └─ req.session.destroy()             ← deletes gpt:sess:<id> from Redis
  └─ res.clearCookie("gpt.sid")        ← tells browser to delete the cookie
```

### Session Fixation Prevention

Before storing user data in the session, we call `req.session.regenerate()`:

```typescript
// routes/auth.ts
req.session.regenerate((err) => {
  // A NEW session ID is generated and issued via Set-Cookie
  // The OLD session ID (which an attacker might know) is invalidated
  req.session.userId = user.id;
  req.session.save(...);
});
```

Without this, an attacker could:
1. Load your login page to get a valid (unauthenticated) session ID
2. Trick the victim into visiting the site with that ID in their cookie
3. After the victim logs in with the same ID, the attacker's pre-known ID is now authenticated

`regenerate()` ensures the session ID changes on every login.

### TypeScript Session Types

The `SessionData` interface from `express-session` is augmented in `types/index.ts`:

```typescript
declare module "express-session" {
  interface SessionData {
    userId: string;
    username: string;
    email: string;
  }
}
```

This gives full type safety on `req.session.userId` without any casts.

---

## Socket.io + Session Integration

This is the most interesting part of the architecture.

### The Problem

Socket.io connections don't go through Express middleware automatically. A WebSocket upgrade is an HTTP request, but it's handled by Socket.io's own server, not Express.

### The Solution

```typescript
// socket/socketServer.ts

// Get the SAME middleware instance used by Express HTTP routes
const sessionMiddleware = getSessionMiddleware();

// Apply it to every incoming Socket.io connection
io.use((socket, next) => {
  // socket.request is a raw Node.js IncomingMessage
  // We feed it into express-session just like a regular HTTP request
  sessionMiddleware(
    socket.request as Request,
    {} as Response,   // Empty object — session middleware doesn't need res
    next as NextFunction
  );
});

// After the session middleware runs, check authentication
io.use((socket, next) => {
  const userId = (socket.request as any).session?.userId;
  if (!userId) return next(new Error("UNAUTHORIZED"));
  socket.data.userId = userId; // Cache for event handlers
  next();
});
```

### Why the same instance?

`getSessionMiddleware()` returns a **singleton** — it creates the middleware once and caches it. This is critical for `MemoryStore` because the in-process session Map must be the same object accessed by both HTTP routes and Socket.io connections.

For Redis, it matters less (both read from the same Redis), but using the same instance avoids creating two Redis connections.

### User Rooms

Each authenticated user is placed in a Socket.io room:

```typescript
socket.join(`user:${userId}`);
```

This allows sending events to all open tabs of a user:

```typescript
// Send to all sockets belonging to this user
io.to(`user:${userId}`).emit("conversation:updated", { id, title });
```

### Session Keepalive

Active socket connections periodically call `session.touch()` to prevent session expiry:

```typescript
const touchInterval = setInterval(() => {
  (socket.request as any).session?.touch?.();
}, 5 * 60 * 1000); // Every 5 minutes
```

Without this, a user could be mid-conversation when their session expires (after 7 days of inactivity), causing a confusing disconnection.

---

## Streaming Chat Flow

```
Client                    Server                        OpenAI
  │                          │                             │
  │  socket.emit("chat:send")│                             │
  │  { conversationId, text }│                             │
  │──────────────────────────▶│                             │
  │                          │  1. Verify session/ownership│
  │                          │  2. Save user message to DB │
  │                          │  3. Create placeholder msg  │
  │◀──────────────────────────│                             │
  │  chat:message (user msg) │                             │
  │                          │                             │
  │◀──────────────────────────│                             │
  │  chat:stream:start       │  POST /v1/chat/completions  │
  │  { messageId }           │  stream: true               │
  │                          │────────────────────────────▶│
  │                          │                             │
  │◀──────────────────────────│◀────────────────────────────│
  │  chat:stream:chunk       │  data: {"delta": "Hello"}   │
  │  { delta: "Hello" }      │                             │
  │                          │◀────────────────────────────│
  │◀──────────────────────────│  data: {"delta": " world"} │
  │  chat:stream:chunk       │                             │
  │  { delta: " world" }     │◀────────────────────────────│
  │                          │  data: [DONE]               │
  │◀──────────────────────────│                             │
  │  chat:stream:end         │  4. Save complete message   │
  │  { totalTokens }         │     to DB                   │
  │                          │  5. Generate title (async)  │
```

The client accumulates `delta` strings in a React reducer and renders them live via `streamingContent` state. The `MessageBubble` component renders a blinking cursor while streaming is active.

---

## API Reference

### Authentication

#### `POST /api/auth/register`
Creates a new user and establishes a session.

**Request:**
```json
{
  "username": "alice",
  "email": "alice@example.com",
  "password": "securepassword123"
}
```

**Response `201`:**
```json
{
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "username": "alice",
    "email": "alice@example.com"
  }
}
```
Sets `Set-Cookie: gpt.sid=...`

---

#### `POST /api/auth/login`
Validates credentials, regenerates session ID, sets session cookie.

**Request:**
```json
{ "email": "alice@example.com", "password": "securepassword123" }
```

**Response `200`:**
```json
{ "user": { "id": "...", "username": "alice", "email": "alice@example.com" } }
```

**Errors:**
- `401 INVALID_CREDENTIALS` — wrong email or password

---

#### `POST /api/auth/logout`
Destroys the session in the store and expires the cookie.

**Response `200`:**
```json
{ "message": "Logged out successfully." }
```

---

#### `GET /api/auth/me`
Returns the current session's user. Used to rehydrate auth state on page load.

**Response `200`:**
```json
{
  "user": { "id": "...", "username": "alice", "email": "alice@example.com" },
  "session": {
    "expiresAt": "2026-03-02T15:00:00.000Z",
    "maxAge": 604800000
  }
}
```

**Errors:**
- `401 UNAUTHENTICATED` — no valid session

---

### Conversations

All routes require authentication (valid session cookie).

#### `GET /api/conversations`
Lists the last 50 conversations for the authenticated user, ordered by most recently updated.

**Response `200`:**
```json
{
  "conversations": [
    { "id": "...", "user_id": "...", "title": "Python sorting algorithms", "model": "gpt-3.5-turbo", "created_at": "...", "updated_at": "..." }
  ]
}
```

---

#### `POST /api/conversations`
Creates a new conversation.

**Request (optional):**
```json
{ "model": "gpt-4" }
```

**Response `201`:**
```json
{ "conversation": { "id": "...", "title": "New Conversation", ... } }
```

---

#### `GET /api/conversations/:id`
Returns a conversation and its full message history.

**Response `200`:**
```json
{
  "conversation": { ... },
  "messages": [
    { "id": "...", "role": "user", "content": "Hello", "tokens": 0, "created_at": "..." },
    { "id": "...", "role": "assistant", "content": "Hi there! ...", "tokens": 42, "created_at": "..." }
  ]
}
```

---

#### `DELETE /api/conversations/:id`
Deletes a conversation and all its messages.

**Response `200`:**
```json
{ "message": "Conversation deleted." }
```

---

#### `GET /api/health`
Health check. Returns `503` if the database is unreachable.

**Response `200`:**
```json
{ "status": "ok", "timestamp": "2026-02-23T...", "uptime": 42.3, "version": "1.0.0" }
```

---

## WebSocket Events

### Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `conversation:create` | `{ model?: string }` | Create new conversation |
| `conversation:delete` | `{ conversationId: string }` | Delete a conversation |
| `chat:send` | `{ conversationId: string, content: string }` | Send a message |

### Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `chat:message` | `Message` | Complete saved message (user or assistant) |
| `chat:stream:start` | `{ messageId, conversationId }` | Stream beginning |
| `chat:stream:chunk` | `{ messageId, delta }` | One text delta |
| `chat:stream:end` | `{ messageId, totalTokens }` | Stream complete |
| `chat:error` | `{ message }` | Non-fatal error |
| `conversation:created` | `Conversation` | New conversation created |
| `conversation:updated` | `{ id, title }` | Title updated after first reply |
| `conversation:deleted` | `{ conversationId }` | Conversation deleted |

---

## Database Schema

```sql
CREATE TABLE users (
  id            TEXT PRIMARY KEY,               -- UUID v4
  username      TEXT UNIQUE NOT NULL,
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,                  -- bcrypt (cost 12)
  created_at    DATETIME DEFAULT (datetime('now')),
  updated_at    DATETIME DEFAULT (datetime('now'))
);

CREATE TABLE conversations (
  id         TEXT PRIMARY KEY,                  -- UUID v4
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL DEFAULT 'New Conversation',
  model      TEXT NOT NULL DEFAULT 'gpt-3.5-turbo',
  created_at DATETIME DEFAULT (datetime('now')),
  updated_at DATETIME DEFAULT (datetime('now'))
);

CREATE TABLE messages (
  id              TEXT PRIMARY KEY,             -- UUID v4
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK(role IN ('user','assistant','system')),
  content         TEXT NOT NULL,
  tokens          INTEGER DEFAULT 0,
  created_at      DATETIME DEFAULT (datetime('now'))
);

-- Indexes for common query patterns
CREATE INDEX idx_conversations_user_id ON conversations(user_id, updated_at DESC);
CREATE INDEX idx_messages_conversation_id ON messages(conversation_id, created_at ASC);
```

**Notes:**
- All IDs are UUID v4 — avoids sequential ID enumeration attacks.
- `ON DELETE CASCADE` ensures no orphaned rows when a user or conversation is deleted.
- WAL mode is enabled for better concurrent read performance.
- Foreign keys are enforced via `PRAGMA foreign_keys = ON`.
- `initSchema()` is called at module load time in `database.ts` (not in the app bootstrap function). This ensures tables exist before any other module calls `db.prepare()` at its own module load time — a Node.js module evaluation order requirement.

---

## Getting Started

### Prerequisites

- Node.js 20+
- npm 9+
- An OpenAI API key
- (Optional) Redis 7+ for persistent sessions

### 1. Clone and configure

```bash
# Create server environment
cp .env.example server/.env
# Edit server/.env — set SESSION_SECRET and OPENAI_API_KEY at minimum
```

### 2. Install dependencies

```bash
# Install server dependencies
cd server && npm install

# Install client dependencies
cd ../client && npm install
```

### 3. Start development servers

**Terminal 1 — Backend:**
```bash
cd server
npm run dev
# Server starts on http://localhost:4000
```

**Terminal 2 — Frontend:**
```bash
cd client
npm run dev
# App starts on http://localhost:3000
```

Open `http://localhost:3000` and register an account.

### With Docker Compose (includes Redis)

```bash
# Set your OpenAI key in server/.env first

# First run, or after any change to a Dockerfile or next.config.js:
docker compose up --build

# Subsequent runs (no code changes):
docker compose up
```

> **Important:** Always use `--build` after modifying a `Dockerfile`, `next.config.js`, or any file that is `COPY`-ed during the image build. Without it, Docker reuses the cached image and your changes won't take effect.

---

## Environment Variables

All variables live in `server/.env` (copy from `.env.example`).

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `NODE_ENV` | No | `development` | `development` or `production` |
| `PORT` | No | `4000` | HTTP/WS listen port |
| `SESSION_SECRET` | **Yes** | — | HMAC signing key for session cookies. Use `openssl rand -hex 64` |
| `REDIS_URL` | No | — | Redis connection string. Falls back to MemoryStore if unset |
| `OPENAI_API_KEY` | **Yes** | — | Your OpenAI API key |
| `OPENAI_DEFAULT_MODEL` | No | `gpt-3.5-turbo` | Default model for new conversations |
| `CORS_ORIGINS` | No | `http://localhost:3000` | Comma-separated allowed origins |
| `DB_PATH` | No | `./data/gpt_clone.db` | SQLite file path |
| `RATE_LIMIT_WINDOW_MS` | No | `60000` | Rate limit window in ms |
| `RATE_LIMIT_MAX` | No | `60` | Max requests per window |

---

## Docker Deep Dive

This section explains exactly what every line of every Docker file does and why it was written that way.

### Core concepts you need first

**Image vs Container**
An *image* is a read-only snapshot — like a class definition. A *container* is a running instance of that image — like an object. `docker compose up --build` builds the images; `docker compose up` starts containers from them.

**Layer caching**
Every instruction in a Dockerfile (`FROM`, `COPY`, `RUN`, etc.) creates a layer. Docker caches each layer by its content hash. If a layer's inputs haven't changed, Docker reuses the cache and skips re-running that step. This is why dependency installation is always done *before* copying source code — `package.json` changes far less often than `src/`.

**Multi-stage builds**
A single Dockerfile can have multiple `FROM` blocks, called stages. Each stage starts from a clean slate. The final stage only copies the artifacts it needs from earlier stages. Everything else — the TypeScript compiler, dev dependencies, build cache — is discarded. The resulting image is small and has no unnecessary tooling.

---

### `server/Dockerfile` — line by line

```dockerfile
FROM node:20-alpine AS base
WORKDIR /app
```

- `node:20-alpine` — Node 20 on Alpine Linux. Alpine is a minimal Linux distro (~5 MB vs ~150 MB for Debian). It has `sh`, `apk`, and not much else — keeps the image small.
- `AS base` — names this stage `base` so later stages can reference it with `--from=base`.
- `WORKDIR /app` — all subsequent `COPY`/`RUN` commands execute inside `/app`. Creates the directory if it doesn't exist.

```dockerfile
FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm ci --only=production
```

- Second stage, also starting from `base`.
- `COPY package.json package-lock.json* ./` — the `*` makes `package-lock.json` optional (tolerates projects that have neither). Only the manifest files are copied — not source code. This is deliberate: if only `src/` changes, this layer's cache is still valid and `npm ci` is skipped.
- `npm ci --only=production` — installs exactly what `package-lock.json` specifies (reproducible), skipping `devDependencies`. These are the deps that will run in production.

```dockerfile
FROM base AS builder
COPY package.json package-lock.json* ./
RUN npm ci
COPY . .
RUN npm run build
```

- Third stage. This one installs *all* dependencies (including `typescript`, `ts-node`, etc.) because it needs to compile.
- `npm ci` without `--only=production` installs devDependencies too.
- `COPY . .` — copies all source files. Intentionally done *after* `npm ci` so that source-only changes don't invalidate the dependency cache.
- `npm run build` — runs `tsc`, compiling `src/` → `dist/`.

```dockerfile
FROM base AS runner
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./package.json

RUN mkdir -p /app/data

EXPOSE 4000
CMD ["node", "dist/index.js"]
```

- The *final* stage. Starts clean from `base` — no TypeScript compiler, no devDependencies.
- `COPY --from=deps` — pulls only the production `node_modules` from the `deps` stage.
- `COPY --from=builder /app/dist` — pulls only the compiled JavaScript.
- `RUN mkdir -p /app/data` — pre-creates the directory where SQLite will write its file. Without this, SQLite would fail if the `server_data` volume isn't mounted yet.
- `EXPOSE 4000` — documents which port the app listens on. Does not actually open the port — that's done in `docker-compose.yml` with `ports:`.
- `CMD ["node", "dist/index.js"]` — the command that runs when the container starts. Uses the exec form (JSON array) instead of shell form (`CMD node dist/index.js`) so signals like `SIGTERM` go directly to Node, not to a shell wrapper — enabling graceful shutdown.

**Why this three-stage structure?**
The `deps` and `builder` stages are separate because they install different sets of packages. If you combined them, a source code change would invalidate the `npm ci` cache for the production deps, forcing a full reinstall on every build.

---

### `client/Dockerfile` — line by line

```dockerfile
FROM node:20-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm ci
```

Same pattern as the server. All deps are installed here (Next.js has no meaningful `--only=production` split at the install stage because the build tooling and runtime are the same package).

```dockerfile
FROM base AS builder
ARG INTERNAL_API_URL=http://localhost:4000
ENV INTERNAL_API_URL=$INTERNAL_API_URL
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build
```

- `ARG INTERNAL_API_URL=http://localhost:4000` — declares a build-time argument with a default. Build args are only available during the build, not at runtime. They're passed from `docker-compose.yml` using `build.args`.
- `ENV INTERNAL_API_URL=$INTERNAL_API_URL` — promotes the build arg into an environment variable so `process.env.INTERNAL_API_URL` is readable inside `npm run build` (i.e., inside `next.config.js`).
- **Why is this necessary?** `output: "standalone"` in `next.config.js` causes Next.js to evaluate `rewrites()` at build time and bake the destination URL into the compiled output. By the time the container is running, the URL is already hard-coded. Runtime environment variables (set via `docker-compose environment:`) arrive too late. The build arg solves this by making the URL available when `npm run build` actually runs.

```dockerfile
FROM base AS runner
ENV NODE_ENV=production
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

EXPOSE 3000
CMD ["node", "server.js"]
```

- `output: "standalone"` in `next.config.js` tells Next.js to produce a self-contained `server.js` with all its dependencies bundled into `.next/standalone`. No `node_modules` directory is needed at runtime.
- `.next/static` and `public/` are copied separately because standalone mode doesn't include them automatically (they're served as static files).
- `CMD ["node", "server.js"]` — the standalone output's entry point.

---

### `docker-compose.yml` — service by service

```yaml
version: "3.9"
```

Specifies the Compose file format version. Version 3.9 supports all modern features including `healthcheck`, `depends_on` conditions, and named volumes.

---

#### Redis service

```yaml
redis:
  image: redis:7-alpine
  restart: unless-stopped
  ports:
    - "6379:6379"
  volumes:
    - redis_data:/data
  command: redis-server --appendonly yes
  healthcheck:
    test: ["CMD", "redis-cli", "ping"]
    interval: 10s
    timeout: 5s
    retries: 5
```

- `image: redis:7-alpine` — uses a pre-built image from Docker Hub. No `build:` block needed.
- `restart: unless-stopped` — Docker restarts this container automatically if it crashes, but not if you explicitly stop it with `docker compose stop`.
- `ports: "6379:6379"` — maps host port 6379 to container port 6379. Format is `"host:container"`. This exposes Redis to your host machine (useful for debugging with `redis-cli` locally). If you don't need that, you can remove `ports` — services on the same Docker network can reach each other by service name regardless.
- `volumes: redis_data:/data` — mounts the named volume `redis_data` at `/data` inside the container. Redis with `--appendonly yes` writes its persistence file there. Named volumes live on the Docker host and survive container restarts and removals.
- `command: redis-server --appendonly yes` — overrides the default `CMD` from the Redis image to enable AOF (Append-Only File) persistence. Without this, all session data is lost on restart.
- `healthcheck` — Docker periodically runs `redis-cli ping`. Until it succeeds, the container's health is `starting`. Other services can use `condition: service_healthy` to wait for it.

---

#### Server service

```yaml
server:
  build:
    context: ./server
    dockerfile: Dockerfile
  restart: unless-stopped
  depends_on:
    redis:
      condition: service_healthy
  env_file:
    - ./server/.env
  environment:
    REDIS_URL: redis://redis:6379
    NODE_ENV: development
  ports:
    - "4000:4000"
  volumes:
    - ./server/src:/app/src
    - server_data:/app/data
  healthcheck:
    test: ["CMD", "curl", "-f", "http://localhost:4000/api/health"]
    interval: 30s
    timeout: 10s
    retries: 3
```

- `build.context: ./server` — the build context is the `server/` directory. All `COPY` instructions in the Dockerfile are relative to this directory.
- `depends_on: redis: condition: service_healthy` — Docker won't start the server container until Redis has passed its healthcheck. Without this, the server might try to connect to Redis before it's ready.
- `env_file: ./server/.env` — loads environment variables from the file. Values here are available as `process.env.X` in the running container.
- `environment:` — individual overrides. These take precedence over `env_file` if the same key appears in both. `REDIS_URL: redis://redis:6379` is set here (not in `.env`) because the hostname `redis` only makes sense inside Docker's network — it would break local development if it were in the `.env` file.
- **Container DNS:** Inside a Docker Compose network, every service name becomes a hostname. `redis://redis:6379` resolves to the Redis container's IP automatically. This is why you can't use `localhost` for cross-service communication — `localhost` always refers to the current container.
- `volumes: ./server/src:/app/src` — a *bind mount*. Maps the host's `./server/src` directory directly into the container at `/app/src`. Changes to source files on the host are instantly visible inside the container, enabling hot-reload. Only useful in development.
- `volumes: server_data:/app/data` — named volume for the SQLite database file. Persists the database across container restarts.

---

#### Client service

```yaml
client:
  build:
    context: ./client
    dockerfile: Dockerfile
    args:
      INTERNAL_API_URL: http://server:4000
  restart: unless-stopped
  depends_on:
    - server
  env_file:
    - ./client/.env.local
  environment:
    NEXT_PUBLIC_API_URL: http://localhost:4000
    NEXT_PUBLIC_SOCKET_URL: http://localhost:4000
    INTERNAL_API_URL: http://server:4000
  ports:
    - "3000:3000"
```

- `build.args: INTERNAL_API_URL: http://server:4000` — passes the build arg to the Dockerfile. The Next.js build uses this to bake `http://server:4000` (container DNS name) into the rewrite proxy destination.
- `environment: NEXT_PUBLIC_API_URL: http://localhost:4000` — a `NEXT_PUBLIC_` variable. The `NEXT_PUBLIC_` prefix tells Next.js to embed this into client-side JavaScript bundles at build time (it becomes a literal string in the browser bundle). The browser uses `localhost:4000` because from the browser's perspective, the server is reachable at `localhost:4000` via the port mapping.
- **The two-URL pattern:**
  - `INTERNAL_API_URL: http://server:4000` — used by Next.js's *server-side* rewrite proxy (container → container, evaluated at build time, baked in via build arg).
  - `NEXT_PUBLIC_API_URL: http://localhost:4000` — used by browser-side code (Socket.io connection URL, evaluated in the user's browser).
- `depends_on: - server` — simple dependency (no health condition). Compose starts the client after the server container *starts*, not after it's ready. This is acceptable because the client just proxies API requests — if the server isn't ready yet the proxied request will fail and the browser will retry.

---

#### Volumes

```yaml
volumes:
  redis_data:
  server_data:
```

Declares the two named volumes. Without this block, Docker Compose would error if a service references a named volume that hasn't been declared. Named volumes are managed by Docker (stored under `/var/lib/docker/volumes/` on Linux) and persist until explicitly deleted with `docker volume rm` or `docker compose down -v`.

---

### The networking picture

Docker Compose automatically creates a bridge network and attaches all services to it. Each service gets a DNS entry equal to its service name:

```
┌─────────────────────────────────────────────────────────────┐
│  Docker bridge network: gpt-clone_default                   │
│                                                             │
│  redis   → 172.18.0.2   (reachable as "redis")             │
│  server  → 172.18.0.3   (reachable as "server")            │
│  client  → 172.18.0.4   (reachable as "client")            │
│                                                             │
└─────────────────────────────────────────────────────────────┘
         │                    │                    │
    6379:6379            4000:4000            3000:3000
         │                    │                    │
    ─────────────────── Host machine ──────────────────────
         │                    │                    │
   localhost:6379       localhost:4000       localhost:3000
                              │                    │
                           Browser              Browser
```

Cross-container calls use service names (`redis`, `server`). Host-to-container calls use `localhost` with the mapped port. Browser-to-container calls also use `localhost` because the browser runs on the host.

---

### Passwords
- Hashed with bcrypt, cost factor 12 (~250ms per hash — slow enough to deter brute force)
- Constant-time comparison in `login()` to prevent timing attacks that reveal whether an email exists

### Session cookie
- `HttpOnly` — not accessible via JavaScript, mitigates XSS
- `Secure` (production only) — HTTPS-only transmission
- `SameSite: lax` — CSRF protection without breaking normal navigation
- Custom name `gpt.sid` — avoids leaking implementation details
- Signed with HMAC-SHA256 — tamper detection without encryption

### Session fixation
- `req.session.regenerate()` on every login issues a fresh session ID

### Rate limiting
- All API routes: 60 requests / minute
- Auth routes: 10 requests / 15 minutes (brute force protection)

### Input validation
- Request body size limited to 10 KB
- SQL injection impossible — prepared statements throughout
- User IDs from session only, never from request body

### CORS
- Explicit allowed-origins list
- `credentials: true` required to allow cookie forwarding

---

## Scalability Notes

### Current limitations (single node)
- SQLite is single-writer; concurrent writes queue up
- MemoryStore does not share sessions across processes

### Scaling to multiple nodes
1. **Set `REDIS_URL`** — sessions are now stored externally and shared across all instances
2. **Replace SQLite with PostgreSQL** — swap `better-sqlite3` with `pg` and update the service layer
3. **Enable Socket.io clustering** with `@socket.io/redis-adapter`:

```typescript
import { createAdapter } from "@socket.io/redis-adapter";
import { createClient } from "redis";

const pubClient = createClient({ url: process.env.REDIS_URL });
const subClient = pubClient.duplicate();
await Promise.all([pubClient.connect(), subClient.connect()]);

io.adapter(createAdapter(pubClient, subClient));
```

This ensures that a socket on Node 1 can emit to a user whose socket is on Node 2 via Redis pub/sub.

4. **Sticky sessions** on your load balancer (required for Socket.io polling fallback) or enforce WebSocket-only transport.

---

## Deployment

### Environment hardening checklist

- [ ] `NODE_ENV=production`
- [ ] `SESSION_SECRET` is a 64-byte random hex string (`openssl rand -hex 64`)
- [ ] `REDIS_URL` is set and Redis is password-protected
- [ ] `CORS_ORIGINS` is set to your exact production domain
- [ ] `cookie.secure = true` (automatic when `NODE_ENV=production`)
- [ ] HTTPS is enforced at the load balancer / reverse proxy level
- [ ] `OPENAI_API_KEY` has appropriate spending limits set in the OpenAI dashboard

### Nginx reverse proxy example

```nginx
server {
  listen 443 ssl;
  server_name yourdomain.com;

  # Frontend
  location / {
    proxy_pass http://localhost:3000;
    proxy_set_header Host $host;
  }

  # Backend API + WebSocket
  location /api/ {
    proxy_pass http://localhost:4000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
  }

  location /socket.io/ {
    proxy_pass http://localhost:4000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    # Increase timeout for long-lived WebSocket connections
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
  }
}
```
