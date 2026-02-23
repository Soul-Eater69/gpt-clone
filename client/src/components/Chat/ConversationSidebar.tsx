"use client";

import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import clsx from "clsx";
import {
  MessageSquare,
  Plus,
  Trash2,
  LogOut,
  Loader2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/hooks/useSocket";
import type { Conversation } from "@/types";

interface Props {
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}

export function ConversationSidebar({
  conversations,
  activeConversationId,
  onSelect,
  onNew,
  onDelete,
}: Props) {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setDeletingId(id);
    onDelete(id);
    setTimeout(() => setDeletingId(null), 300);
  };

  return (
    <aside className="flex h-full w-[260px] flex-shrink-0 flex-col bg-surface-secondary">
      {/* New chat button */}
      <div className="p-3">
        <button
          onClick={onNew}
          className="flex w-full items-center gap-2 rounded-lg border border-surface-tertiary px-3 py-2.5 text-sm font-medium text-gray-200 transition-colors hover:bg-surface-tertiary"
        >
          <Plus className="h-4 w-4" />
          New conversation
        </button>
      </div>

      {/* Conversation list */}
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {conversations.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-gray-500">
            <MessageSquare className="h-8 w-8 opacity-30" />
            <p>No conversations yet.</p>
            <p className="text-xs">Click &quot;New conversation&quot; to start.</p>
          </div>
        ) : (
          <ul className="space-y-0.5">
            {conversations.map((conv) => (
              <li key={conv.id}>
                <button
                  onClick={() => onSelect(conv.id)}
                  className={clsx(
                    "group flex w-full items-start gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
                    conv.id === activeConversationId
                      ? "bg-surface-tertiary text-white"
                      : "text-gray-300 hover:bg-surface-tertiary/60"
                  )}
                >
                  <MessageSquare className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 opacity-50" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium leading-tight">{conv.title}</p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      {formatDistanceToNow(new Date(conv.updated_at), { addSuffix: true })}
                    </p>
                  </div>
                  <button
                    onClick={(e) => handleDelete(e, conv.id)}
                    className="ml-1 flex-shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
                    title="Delete"
                  >
                    {deletingId === conv.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5 text-gray-400 hover:text-red-400" />
                    )}
                  </button>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Footer: connection status + user */}
      <div className="border-t border-surface-tertiary p-3 space-y-2">
        {/* Connection indicator */}
        <div className="flex items-center gap-1.5 text-xs text-gray-500">
          {connected ? (
            <>
              <Wifi className="h-3 w-3 text-accent" />
              <span>Connected</span>
            </>
          ) : (
            <>
              <WifiOff className="h-3 w-3 text-red-400" />
              <span className="text-red-400">Disconnected</span>
            </>
          )}
        </div>

        {/* User + logout */}
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white uppercase">
            {user?.username?.[0] ?? "?"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-gray-200">{user?.username}</p>
            <p className="truncate text-[10px] text-gray-500">{user?.email}</p>
          </div>
          <button
            onClick={logout}
            className="flex-shrink-0 text-gray-500 hover:text-gray-300"
            title="Logout"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
