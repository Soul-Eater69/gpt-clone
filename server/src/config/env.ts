/**
 * config/env.ts
 *
 * Validates and exports all environment variables at startup.
 * Failing early with a clear message is far better than a cryptic
 * undefined-access crash deep inside a handler.
 */

import "dotenv/config";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

export const env = {
  NODE_ENV: optional("NODE_ENV", "development") as "development" | "production" | "test",
  PORT: parseInt(optional("PORT", "4000"), 10),

  // ── Session ────────────────────────────────────────────────────────────────
  // SESSION_SECRET signs the session ID cookie.
  // Use a long, random value (openssl rand -hex 64).
  SESSION_SECRET: requireEnv("SESSION_SECRET"),

  // ── Redis (optional — falls back to MemoryStore) ──────────────────────────
  // Format: redis://[:password@]host[:port][/db]
  REDIS_URL: process.env.REDIS_URL ?? null,

  // ── OpenAI ─────────────────────────────────────────────────────────────────
  OPENAI_API_KEY: requireEnv("OPENAI_API_KEY"),
  OPENAI_DEFAULT_MODEL: optional("OPENAI_DEFAULT_MODEL", "gpt-3.5-turbo"),

  // ── CORS ───────────────────────────────────────────────────────────────────
  // Comma-separated list of allowed origins, e.g. http://localhost:3000
  CORS_ORIGINS: optional("CORS_ORIGINS", "http://localhost:3000").split(","),

  // ── Database ───────────────────────────────────────────────────────────────
  DB_PATH: optional("DB_PATH", "./data/gpt_clone.db"),

  // ── Rate limiting ──────────────────────────────────────────────────────────
  RATE_LIMIT_WINDOW_MS: parseInt(optional("RATE_LIMIT_WINDOW_MS", "60000"), 10),
  RATE_LIMIT_MAX: parseInt(optional("RATE_LIMIT_MAX", "60"), 10),
} as const;
