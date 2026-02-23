"use client";

import { useEffect, useRef } from "react";
import { Loader2, Bot } from "lucide-react";
import { MessageBubble } from "./MessageBubble";
import { MessageInput } from "./MessageInput";
import type { Message } from "@/types";

interface Props {
  conversationId: string | null;
  messages: Message[];
  streamingMessageId: string | null;
  streamingContent: string;
  isLoading: boolean;
  error: string | null;
  onSend: (content: string) => void;
  onDismissError: () => void;
}

export function ChatWindow({
  conversationId,
  messages,
  streamingMessageId,
  streamingContent,
  isLoading,
  error,
  onSend,
  onDismissError,
}: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages / streaming chunks
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streamingContent]);

  if (!conversationId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-surface-secondary">
          <Bot className="h-8 w-8 text-accent" />
        </div>
        <div>
          <h2 className="text-xl font-semibold text-white">How can I help you?</h2>
          <p className="mt-1 text-sm text-gray-500">
            Select a conversation or start a new one.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-gray-500" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-gray-500">
            <Bot className="h-10 w-10 opacity-20" />
            <p className="text-sm">Send a message to start the conversation.</p>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl">
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                isStreaming={msg.id === streamingMessageId}
                streamingContent={msg.id === streamingMessageId ? streamingContent : undefined}
              />
            ))}
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="mx-auto max-w-3xl px-4">
            <div className="flex items-center justify-between rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
              <span>{error}</span>
              <button onClick={onDismissError} className="ml-2 hover:text-red-300">
                ✕
              </button>
            </div>
          </div>
        )}

        <div ref={bottomRef} className="h-4" />
      </div>

      {/* Input */}
      <MessageInput
        onSend={onSend}
        disabled={!conversationId}
        isStreaming={!!streamingMessageId}
      />
    </div>
  );
}
