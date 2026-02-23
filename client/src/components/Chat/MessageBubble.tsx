"use client";

import clsx from "clsx";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";
import { Bot, User, Copy, Check } from "lucide-react";
import { useState } from "react";
import type { Message } from "@/types";

interface Props {
  message: Message;
  isStreaming?: boolean;
  streamingContent?: string;
}

export function MessageBubble({ message, isStreaming = false, streamingContent = "" }: Props) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";

  // Use streaming content while streaming, otherwise use persisted content
  const displayContent = isStreaming ? streamingContent : message.content;

  const copyMessage = () => {
    navigator.clipboard.writeText(displayContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className={clsx(
        "message-enter group flex gap-4 px-4 py-6",
        isUser ? "justify-end" : "justify-start"
      )}
    >
      {/* Avatar — assistant only on left */}
      {!isUser && (
        <div className="flex-shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent">
            <Bot className="h-4 w-4 text-white" />
          </div>
        </div>
      )}

      {/* Bubble */}
      <div
        className={clsx(
          "relative max-w-[75%] rounded-2xl px-4 py-3 text-sm",
          isUser
            ? "rounded-tr-sm bg-surface-input text-gray-100"
            : "rounded-tl-sm bg-surface-secondary text-gray-100"
        )}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap leading-relaxed">{displayContent}</p>
        ) : (
          <div className={clsx("prose prose-invert max-w-none text-sm", isStreaming && !displayContent && "streaming-cursor")}>
            {displayContent ? (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  code({ className, children, ...props }) {
                    const match = /language-(\w+)/.exec(className ?? "");
                    const isBlock = !!match;
                    return isBlock ? (
                      <SyntaxHighlighter
                        style={vscDarkPlus as Record<string, React.CSSProperties>}
                        language={match[1]}
                        PreTag="div"
                        className="!mt-2 !mb-2 rounded-lg text-xs"
                      >
                        {String(children).replace(/\n$/, "")}
                      </SyntaxHighlighter>
                    ) : (
                      <code className={className} {...props}>
                        {children}
                      </code>
                    );
                  },
                }}
              >
                {displayContent}
              </ReactMarkdown>
            ) : null}
            {isStreaming && displayContent && (
              <span className="animate-blink ml-0.5 text-accent">▋</span>
            )}
          </div>
        )}

        {/* Copy button — appears on hover for assistant messages */}
        {!isUser && !isStreaming && displayContent && (
          <button
            onClick={copyMessage}
            className="absolute -right-2 -top-2 hidden rounded-md border border-surface-tertiary bg-surface-secondary p-1 text-gray-500 shadow-sm hover:text-gray-200 group-hover:flex"
            title="Copy"
          >
            {copied ? <Check className="h-3 w-3 text-green-400" /> : <Copy className="h-3 w-3" />}
          </button>
        )}
      </div>

      {/* Avatar — user on right */}
      {isUser && (
        <div className="flex-shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-tertiary">
            <User className="h-4 w-4 text-gray-300" />
          </div>
        </div>
      )}
    </div>
  );
}
