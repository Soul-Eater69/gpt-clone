/**
 * services/conversationService.ts
 *
 * CRUD operations for conversations and messages.
 * All queries use prepared statements for performance and safety.
 */

import { v4 as uuidv4 } from "uuid";
import { db } from "../config/database";
import type { ConversationRow, MessageRow } from "../types";
import { createError } from "../middleware/errorHandler";

// ── Prepared statements ─────────────────────────────────────────────────────

const stmtCreateConversation = db.prepare<[string, string, string]>(`
  INSERT INTO conversations (id, user_id, model) VALUES (?, ?, ?)
`);

const stmtGetConversation = db.prepare<[string]>(`
  SELECT * FROM conversations WHERE id = ?
`);

const stmtListConversations = db.prepare<[string]>(`
  SELECT * FROM conversations
  WHERE user_id = ?
  ORDER BY updated_at DESC
  LIMIT 50
`);

const stmtUpdateTitle = db.prepare<[string, string]>(`
  UPDATE conversations
  SET title = ?, updated_at = datetime('now')
  WHERE id = ?
`);

const stmtTouchConversation = db.prepare<[string]>(`
  UPDATE conversations SET updated_at = datetime('now') WHERE id = ?
`);

const stmtDeleteConversation = db.prepare<[string, string]>(`
  DELETE FROM conversations WHERE id = ? AND user_id = ?
`);

const stmtInsertMessage = db.prepare<[string, string, string, string, number]>(`
  INSERT INTO messages (id, conversation_id, role, content, tokens)
  VALUES (?, ?, ?, ?, ?)
`);

const stmtGetMessages = db.prepare<[string]>(`
  SELECT * FROM messages
  WHERE conversation_id = ?
  ORDER BY created_at ASC
`);

const stmtGetMessage = db.prepare<[string]>(`
  SELECT * FROM messages WHERE id = ?
`);

const stmtUpdateMessageContent = db.prepare<[string, number, string]>(`
  UPDATE messages SET content = ?, tokens = ? WHERE id = ?
`);

// ── Service ─────────────────────────────────────────────────────────────────

export const conversationService = {
  create(userId: string, model: string): ConversationRow {
    const id = uuidv4();
    stmtCreateConversation.run(id, userId, model);
    return stmtGetConversation.get(id) as ConversationRow;
  },

  get(conversationId: string, userId: string): ConversationRow {
    const conv = stmtGetConversation.get(conversationId) as ConversationRow | undefined;
    if (!conv) throw createError("Conversation not found.", 404, "NOT_FOUND");
    if (conv.user_id !== userId) throw createError("Forbidden.", 403, "FORBIDDEN");
    return conv;
  },

  list(userId: string): ConversationRow[] {
    return stmtListConversations.all(userId) as ConversationRow[];
  },

  updateTitle(conversationId: string, title: string): void {
    stmtUpdateTitle.run(title, conversationId);
  },

  delete(conversationId: string, userId: string): void {
    const result = stmtDeleteConversation.run(conversationId, userId);
    if (result.changes === 0) throw createError("Conversation not found.", 404, "NOT_FOUND");
  },

  // ── Messages ──────────────────────────────────────────────────────────────

  addMessage(
    conversationId: string,
    role: "user" | "assistant" | "system",
    content: string,
    tokens = 0
  ): MessageRow {
    const id = uuidv4();
    stmtInsertMessage.run(id, conversationId, role, content, tokens);
    stmtTouchConversation.run(conversationId);
    return stmtGetMessage.get(id) as MessageRow;
  },

  getMessages(conversationId: string): MessageRow[] {
    return stmtGetMessages.all(conversationId) as MessageRow[];
  },

  /** Update the content of an existing message (used after streaming completes) */
  finaliseMessage(messageId: string, content: string, tokens: number): void {
    stmtUpdateMessageContent.run(content, tokens, messageId);
  },

  /** Returns the last N messages formatted for the OpenAI messages array */
  getOpenAIHistory(conversationId: string, limit = 20) {
    const rows = stmtGetMessages.all(conversationId) as MessageRow[];
    // Take the most recent `limit` messages to stay within context window.
    return rows.slice(-limit).map((m) => ({ role: m.role, content: m.content }));
  },
};
