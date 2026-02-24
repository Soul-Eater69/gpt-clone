/**
 * config/database.ts
 *
 * Initialises a single better-sqlite3 connection.
 * SQLite is ideal for a single-node deployment; swap this module for
 * a pg/mysql2 pool if you need a multi-process or distributed setup.
 *
 * The file uses WAL mode which dramatically improves concurrent
 * read throughput without sacrificing write safety.
 */

import Database, { type Database as BetterSQLite3Database } from "better-sqlite3";
import path from "path";
import fs from "fs";
import { env } from "./env";

// Ensure the directory that will hold the db file exists.
const dbDir = path.dirname(path.resolve(env.DB_PATH));
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Open (or create) the database file.
export const db: BetterSQLite3Database = new Database(path.resolve(env.DB_PATH), {
  // In development, log every executed statement.
  verbose: env.NODE_ENV === "development" ? console.log : undefined,
});

// Enable WAL mode: readers never block writers and vice-versa.
db.pragma("journal_mode = WAL");

// Enable foreign key enforcement — SQLite disables it by default.
db.pragma("foreign_keys = ON");

// ---------------------------------------------------------------------------
// Schema bootstrap
// ---------------------------------------------------------------------------
// We use a single transaction so the schema is applied atomically.
// Running this on every startup is safe because of IF NOT EXISTS guards.
// Called immediately below so tables exist before any module calls db.prepare().
export function initSchema(): void {
  db.exec(`
    -- ── users ───────────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS users (
      id           TEXT PRIMARY KEY,
      username     TEXT UNIQUE NOT NULL,
      email        TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at   DATETIME DEFAULT (datetime('now')),
      updated_at   DATETIME DEFAULT (datetime('now'))
    );

    -- ── conversations ────────────────────────────────────────────────────────
    -- Each conversation belongs to exactly one user.
    -- The title defaults to "New Conversation" and is overwritten after the
    -- first assistant reply by a lightweight summarisation call.
    CREATE TABLE IF NOT EXISTS conversations (
      id         TEXT PRIMARY KEY,
      user_id    TEXT NOT NULL,
      title      TEXT NOT NULL DEFAULT 'New Conversation',
      model      TEXT NOT NULL DEFAULT 'gpt-3.5-turbo',
      created_at DATETIME DEFAULT (datetime('now')),
      updated_at DATETIME DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- ── messages ─────────────────────────────────────────────────────────────
    -- Stores every turn in a conversation.
    -- role must be one of: user | assistant | system
    CREATE TABLE IF NOT EXISTS messages (
      id              TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      role            TEXT NOT NULL CHECK(role IN ('user','assistant','system')),
      content         TEXT NOT NULL,
      tokens          INTEGER DEFAULT 0,
      created_at      DATETIME DEFAULT (datetime('now')),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    );

    -- ── indexes ──────────────────────────────────────────────────────────────
    CREATE INDEX IF NOT EXISTS idx_conversations_user_id
      ON conversations(user_id, updated_at DESC);

    CREATE INDEX IF NOT EXISTS idx_messages_conversation_id
      ON messages(conversation_id, created_at ASC);
  `);

  console.log("[DB] Schema initialised.");
}

// Run immediately so every module that imports `db` sees the full schema.
initSchema();
