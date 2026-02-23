/**
 * types/index.ts
 *
 * Central type definitions for the entire server.
 * Augments express-session to include our custom session fields
 * so TypeScript knows what lives on `req.session`.
 */

import type { Request } from "express";
import type { Session, SessionData } from "express-session";
import type { Socket } from "socket.io";

// ---------------------------------------------------------------------------
// Session augmentation
// ---------------------------------------------------------------------------
// express-session ships with an interface called SessionData that you can
// extend via module augmentation.  Every field you add here becomes available
// (with proper types) on `req.session` throughout the app.
declare module "express-session" {
  interface SessionData {
    /** Authenticated user's database ID (uuid) */
    userId: string;
    /** Display name stored at login time for convenience */
    username: string;
    /** Email stored at login time */
    email: string;
  }
}

// ---------------------------------------------------------------------------
// Database row types
// ---------------------------------------------------------------------------

export interface UserRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  created_at: string;
  updated_at: string;
}

export interface ConversationRow {
  id: string;
  user_id: string;
  title: string;
  model: string;
  created_at: string;
  updated_at: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  tokens: number;
  created_at: string;
}

// ---------------------------------------------------------------------------
// API / Service types
// ---------------------------------------------------------------------------

export interface AuthenticatedRequest extends Request {
  session: Session & Partial<SessionData> & {
    userId: string;
    username: string;
    email: string;
  };
}

// ---------------------------------------------------------------------------
// Socket.io types
// ---------------------------------------------------------------------------

/** Per-socket server-to-client events */
export interface ServerToClientEvents {
  /** A complete message (user or assistant) saved to DB */
  "chat:message": (message: MessageRow) => void;
  /** Streaming has started for an assistant response */
  "chat:stream:start": (payload: { messageId: string; conversationId: string }) => void;
  /** One text delta chunk from the stream */
  "chat:stream:chunk": (payload: { messageId: string; delta: string }) => void;
  /** Streaming is complete */
  "chat:stream:end": (payload: { messageId: string; totalTokens: number }) => void;
  /** A non-fatal error occurred */
  "chat:error": (payload: { message: string }) => void;
  /** A conversation was created */
  "conversation:created": (conversation: ConversationRow) => void;
  /** A conversation title was updated */
  "conversation:updated": (conversation: Pick<ConversationRow, "id" | "title">) => void;
  /** A conversation was deleted */
  "conversation:deleted": (payload: { conversationId: string }) => void;
}

/** Per-socket client-to-server events */
export interface ClientToServerEvents {
  /** Send a new chat message */
  "chat:send": (payload: {
    conversationId: string;
    content: string;
  }) => void;
  /** Create a new conversation */
  "conversation:create": (payload: { model?: string }) => void;
  /** Delete a conversation */
  "conversation:delete": (payload: { conversationId: string }) => void;
}

/** Socket-level data (attached to `socket.data`) */
export interface SocketData {
  userId: string;
  username: string;
}

/** Typed Socket shorthand */
export type AppSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;
