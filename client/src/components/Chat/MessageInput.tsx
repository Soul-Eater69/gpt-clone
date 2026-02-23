"use client";

import { useState, useRef, KeyboardEvent } from "react";
import { Send, Square } from "lucide-react";
import clsx from "clsx";

interface Props {
  onSend: (content: string) => void;
  disabled?: boolean;
  isStreaming?: boolean;
}

export function MessageInput({ onSend, disabled = false, isStreaming = false }: Props) {
  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const canSend = text.trim().length > 0 && !disabled && !isStreaming;

  const submit = () => {
    if (!canSend) return;
    onSend(text);
    setText("");
    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const handleInput = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
  };

  return (
    <div className="border-t border-surface-tertiary bg-surface px-4 py-4">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-end gap-2 rounded-2xl border border-surface-tertiary bg-surface-input px-4 py-3 focus-within:border-accent/50 focus-within:ring-1 focus-within:ring-accent/30">
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            onInput={handleInput}
            disabled={disabled}
            rows={1}
            placeholder={isStreaming ? "Waiting for response…" : "Message GPT Clone…"}
            className="flex-1 resize-none bg-transparent text-sm text-gray-100 placeholder-gray-500 outline-none"
            style={{ maxHeight: "200px" }}
          />

          <button
            onClick={submit}
            disabled={!canSend}
            className={clsx(
              "flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg transition-colors",
              canSend
                ? "bg-accent text-white hover:bg-accent-hover"
                : "bg-surface-tertiary text-gray-600"
            )}
            title={isStreaming ? "Generating…" : "Send (Enter)"}
          >
            {isStreaming ? (
              <Square className="h-3.5 w-3.5" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <p className="mt-2 text-center text-[11px] text-gray-600">
          Press{" "}
          <kbd className="rounded border border-gray-700 px-1 font-mono text-[10px]">Enter</kbd> to
          send,{" "}
          <kbd className="rounded border border-gray-700 px-1 font-mono text-[10px]">
            Shift+Enter
          </kbd>{" "}
          for a new line.
        </p>
      </div>
    </div>
  );
}
