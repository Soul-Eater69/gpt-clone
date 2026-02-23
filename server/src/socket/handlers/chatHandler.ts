/**
 * socket/handlers/chatHandler.ts
 *
 * Handles all real-time chat events.
 *
 * Streaming flow:
 *   client emits  "chat:send"          → server saves user message
 *   server emits  "chat:stream:start"  → client prepares a placeholder bubble
 *   server emits  "chat:stream:chunk"  → client appends delta text
 *   server emits  "chat:stream:end"    → client finalises the bubble
 *
 * The client's session (via socket.data.userId) is used for every DB query so
 * users can NEVER access another user's conversations.
 */

import type { Server as IOServer } from "socket.io";
import { conversationService } from "../../services/conversationService";
import { openaiService } from "../../services/openaiService";
import { env } from "../../config/env";
import type {
  AppSocket,
  ServerToClientEvents,
  ClientToServerEvents,
  SocketData,
} from "../../types";

export function registerChatHandlers(
  io: IOServer<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>,
  socket: AppSocket
): void {
  const userId = socket.data.userId;

  // ── conversation:create ──────────────────────────────────────────────────
  socket.on("conversation:create", ({ model } = {}) => {
    try {
      const conversation = conversationService.create(
        userId,
        model ?? env.OPENAI_DEFAULT_MODEL
      );
      socket.emit("conversation:created", conversation);
    } catch (err: unknown) {
      socket.emit("chat:error", { message: (err as Error).message });
    }
  });

  // ── conversation:delete ──────────────────────────────────────────────────
  socket.on("conversation:delete", ({ conversationId }) => {
    try {
      conversationService.delete(conversationId, userId);
      socket.emit("conversation:deleted", { conversationId });
    } catch (err: unknown) {
      socket.emit("chat:error", { message: (err as Error).message });
    }
  });

  // ── chat:send ────────────────────────────────────────────────────────────
  socket.on("chat:send", async ({ conversationId, content }) => {
    try {
      // 1. Verify the conversation belongs to this user.
      const conversation = conversationService.get(conversationId, userId);

      // 2. Save the user's message to the database.
      const userMsg = conversationService.addMessage(conversationId, "user", content);
      socket.emit("chat:message", userMsg);

      // 3. Build the message history for OpenAI (last 20 turns).
      const history = conversationService.getOpenAIHistory(conversationId);

      // 4. Create a placeholder assistant message row so the client has an ID
      //    to target during streaming.
      const assistantMsg = conversationService.addMessage(
        conversationId,
        "assistant",
        "" // will be filled in after streaming
      );

      socket.emit("chat:stream:start", {
        messageId: assistantMsg.id,
        conversationId,
      });

      // 5. Open the streaming request to OpenAI.
      const stream = await openaiService.streamChat(history, conversation.model);

      let fullContent = "";
      let totalTokens = 0;

      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content ?? "";
        if (delta) {
          fullContent += delta;
          socket.emit("chat:stream:chunk", { messageId: assistantMsg.id, delta });
        }

        // Capture token usage if provided in the final chunk.
        if (chunk.usage) {
          totalTokens = chunk.usage.total_tokens ?? 0;
        }
      }

      // 6. Persist the complete assistant message.
      conversationService.finaliseMessage(assistantMsg.id, fullContent, totalTokens);

      socket.emit("chat:stream:end", {
        messageId: assistantMsg.id,
        totalTokens,
      });

      // 7. Generate a title after the first user message (async, non-blocking).
      const messages = conversationService.getMessages(conversationId);
      if (messages.filter((m) => m.role === "user").length === 1) {
        openaiService.generateTitle(content).then((title) => {
          conversationService.updateTitle(conversationId, title);
          socket.emit("conversation:updated", { id: conversationId, title });
        });
      }
    } catch (err: unknown) {
      console.error("[chatHandler] Error:", err);
      socket.emit("chat:error", { message: (err as Error).message ?? "An error occurred." });
    }
  });
}
