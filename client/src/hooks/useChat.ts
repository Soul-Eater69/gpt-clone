"use client";

/**
 * hooks/useChat.ts
 *
 * Central hook that manages:
 *   • Conversation list (sidebar)
 *   • Active conversation + its messages
 *   • Streaming in-progress state
 *   • All Socket.io event subscriptions
 *
 * This hook is the single source of truth for chat state.
 * Components just read from it and call its actions.
 */

import { useEffect, useRef, useCallback, useReducer } from "react";
import { conversationsApi } from "@/lib/api";
import { useSocket } from "./useSocket";
import type { Conversation, Message } from "@/types";

// ── State shape ─────────────────────────────────────────────────────────────

interface ChatState {
  conversations: Conversation[];
  activeConversationId: string | null;
  messages: Message[];
  streamingMessageId: string | null; // ID of the message currently streaming
  streamingContent: string;          // Accumulated text of streaming message
  isLoading: boolean;
  error: string | null;
}

type Action =
  | { type: "SET_CONVERSATIONS"; payload: Conversation[] }
  | { type: "ADD_CONVERSATION"; payload: Conversation }
  | { type: "UPDATE_CONVERSATION"; payload: Pick<Conversation, "id" | "title"> }
  | { type: "DELETE_CONVERSATION"; payload: string }
  | { type: "SET_ACTIVE"; payload: string | null }
  | { type: "SET_MESSAGES"; payload: Message[] }
  | { type: "ADD_MESSAGE"; payload: Message }
  | { type: "STREAM_START"; payload: { messageId: string; conversationId: string } }
  | { type: "STREAM_CHUNK"; payload: string }
  | { type: "STREAM_END"; payload: { messageId: string; totalTokens: number } }
  | { type: "SET_LOADING"; payload: boolean }
  | { type: "SET_ERROR"; payload: string | null };

function reducer(state: ChatState, action: Action): ChatState {
  switch (action.type) {
    case "SET_CONVERSATIONS":
      return { ...state, conversations: action.payload };
    case "ADD_CONVERSATION":
      return { ...state, conversations: [action.payload, ...state.conversations] };
    case "UPDATE_CONVERSATION":
      return {
        ...state,
        conversations: state.conversations.map((c) =>
          c.id === action.payload.id ? { ...c, title: action.payload.title } : c
        ),
      };
    case "DELETE_CONVERSATION":
      return {
        ...state,
        conversations: state.conversations.filter((c) => c.id !== action.payload),
        activeConversationId:
          state.activeConversationId === action.payload ? null : state.activeConversationId,
        messages: state.activeConversationId === action.payload ? [] : state.messages,
      };
    case "SET_ACTIVE":
      return { ...state, activeConversationId: action.payload, messages: [] };
    case "SET_MESSAGES":
      return { ...state, messages: action.payload };
    case "ADD_MESSAGE":
      return { ...state, messages: [...state.messages, action.payload] };
    case "STREAM_START":
      return {
        ...state,
        streamingMessageId: action.payload.messageId,
        streamingContent: "",
      };
    case "STREAM_CHUNK":
      return { ...state, streamingContent: state.streamingContent + action.payload };
    case "STREAM_END":
      return {
        ...state,
        streamingMessageId: null,
        streamingContent: "",
        // The finalised message is already in DB; the server will push it via chat:message
        // but we add it here optimistically for instant UI update.
        messages: state.messages.map((m) =>
          m.id === action.payload.messageId
            ? { ...m, content: state.streamingContent, tokens: action.payload.totalTokens }
            : m
        ),
      };
    case "SET_LOADING":
      return { ...state, isLoading: action.payload };
    case "SET_ERROR":
      return { ...state, error: action.payload };
    default:
      return state;
  }
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export function useChat() {
  const { socket } = useSocket();
  const [state, dispatch] = useReducer(reducer, {
    conversations: [],
    activeConversationId: null,
    messages: [],
    streamingMessageId: null,
    streamingContent: "",
    isLoading: false,
    error: null,
  });

  // Ref prevents stale closures in socket event handlers
  const stateRef = useRef(state);
  stateRef.current = state;

  // ── Load conversation list ───────────────────────────────────────────────
  useEffect(() => {
    conversationsApi
      .list()
      .then(({ data }) => dispatch({ type: "SET_CONVERSATIONS", payload: data.conversations }))
      .catch(() => {});
  }, []);

  // ── Socket.io event subscriptions ───────────────────────────────────────
  useEffect(() => {
    const onMessage = (msg: Message) => {
      // Only add if it belongs to the active conversation
      if (msg.conversation_id === stateRef.current.activeConversationId) {
        // Avoid duplicate if we already added it optimistically
        const exists = stateRef.current.messages.some((m) => m.id === msg.id);
        if (!exists) dispatch({ type: "ADD_MESSAGE", payload: msg });
      }
    };

    const onStreamStart = (payload: { messageId: string; conversationId: string }) => {
      // Add an empty placeholder message for the streaming bubble
      const placeholder: Message = {
        id: payload.messageId,
        conversation_id: payload.conversationId,
        role: "assistant",
        content: "",
        tokens: 0,
        created_at: new Date().toISOString(),
      };
      dispatch({ type: "ADD_MESSAGE", payload: placeholder });
      dispatch({ type: "STREAM_START", payload });
    };

    const onStreamChunk = ({ messageId, delta }: { messageId: string; delta: string }) => {
      if (messageId === stateRef.current.streamingMessageId) {
        dispatch({ type: "STREAM_CHUNK", payload: delta });
      }
    };

    const onStreamEnd = (payload: { messageId: string; totalTokens: number }) => {
      dispatch({ type: "STREAM_END", payload });
    };

    const onConversationCreated = (conv: Conversation) => {
      dispatch({ type: "ADD_CONVERSATION", payload: conv });
    };

    const onConversationUpdated = (conv: Pick<Conversation, "id" | "title">) => {
      dispatch({ type: "UPDATE_CONVERSATION", payload: conv });
    };

    const onConversationDeleted = ({ conversationId }: { conversationId: string }) => {
      dispatch({ type: "DELETE_CONVERSATION", payload: conversationId });
    };

    const onError = ({ message }: { message: string }) => {
      dispatch({ type: "SET_ERROR", payload: message });
    };

    socket.on("chat:message", onMessage);
    socket.on("chat:stream:start", onStreamStart);
    socket.on("chat:stream:chunk", onStreamChunk);
    socket.on("chat:stream:end", onStreamEnd);
    socket.on("conversation:created", onConversationCreated);
    socket.on("conversation:updated", onConversationUpdated);
    socket.on("conversation:deleted", onConversationDeleted);
    socket.on("chat:error", onError);

    return () => {
      socket.off("chat:message", onMessage);
      socket.off("chat:stream:start", onStreamStart);
      socket.off("chat:stream:chunk", onStreamChunk);
      socket.off("chat:stream:end", onStreamEnd);
      socket.off("conversation:created", onConversationCreated);
      socket.off("conversation:updated", onConversationUpdated);
      socket.off("conversation:deleted", onConversationDeleted);
      socket.off("chat:error", onError);
    };
  }, [socket]);

  // ── Actions ──────────────────────────────────────────────────────────────

  const selectConversation = useCallback(
    async (id: string) => {
      dispatch({ type: "SET_ACTIVE", payload: id });
      dispatch({ type: "SET_LOADING", payload: true });
      try {
        const { data } = await conversationsApi.get(id);
        dispatch({ type: "SET_MESSAGES", payload: data.messages });
      } catch {
        dispatch({ type: "SET_ERROR", payload: "Failed to load conversation." });
      } finally {
        dispatch({ type: "SET_LOADING", payload: false });
      }
    },
    []
  );

  const newConversation = useCallback(
    (model?: string) => {
      socket.emit("conversation:create", { model });
    },
    [socket]
  );

  const deleteConversation = useCallback(
    (conversationId: string) => {
      socket.emit("conversation:delete", { conversationId });
    },
    [socket]
  );

  const sendMessage = useCallback(
    (content: string) => {
      const { activeConversationId } = stateRef.current;
      if (!activeConversationId || !content.trim()) return;

      dispatch({ type: "SET_ERROR", payload: null });
      socket.emit("chat:send", {
        conversationId: activeConversationId,
        content: content.trim(),
      });
    },
    [socket]
  );

  const dismissError = useCallback(() => {
    dispatch({ type: "SET_ERROR", payload: null });
  }, []);

  return {
    ...state,
    selectConversation,
    newConversation,
    deleteConversation,
    sendMessage,
    dismissError,
  };
}
