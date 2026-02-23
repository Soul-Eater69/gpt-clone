/**
 * types/index.ts — shared type definitions for the frontend
 */

export interface User {
  id: string;
  username: string;
  email: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  model: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  tokens: number;
  created_at: string;
}

// Socket.io event payloads (mirrored from server types)
export interface StreamStartPayload {
  messageId: string;
  conversationId: string;
}

export interface StreamChunkPayload {
  messageId: string;
  delta: string;
}

export interface StreamEndPayload {
  messageId: string;
  totalTokens: number;
}

export interface ChatErrorPayload {
  message: string;
}
