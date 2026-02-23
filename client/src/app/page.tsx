"use client";

/**
 * app/page.tsx — Main chat page
 *
 * Session check:
 *   If `useAuth().loading` is true, we show a spinner while the /api/auth/me
 *   request resolves.  If the session is invalid (user is null after loading),
 *   we redirect to /login.  All of this happens client-side using the Auth
 *   context, so no server component / middleware complexity is needed.
 */

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useChat } from "@/hooks/useChat";
import { ConversationSidebar } from "@/components/Chat/ConversationSidebar";
import { ChatWindow } from "@/components/Chat/ChatWindow";

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const {
    conversations,
    activeConversationId,
    messages,
    streamingMessageId,
    streamingContent,
    isLoading,
    error,
    selectConversation,
    newConversation,
    deleteConversation,
    sendMessage,
    dismissError,
  } = useChat();

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-gray-500" />
      </div>
    );
  }

  if (!user) return null; // Redirect in progress

  return (
    <div className="flex h-full">
      {/* Left sidebar — conversation history */}
      <ConversationSidebar
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelect={selectConversation}
        onNew={() => newConversation()}
        onDelete={deleteConversation}
      />

      {/* Main chat area */}
      <main className="flex flex-1 flex-col overflow-hidden bg-surface">
        <ChatWindow
          conversationId={activeConversationId}
          messages={messages}
          streamingMessageId={streamingMessageId}
          streamingContent={streamingContent}
          isLoading={isLoading}
          error={error}
          onSend={sendMessage}
          onDismissError={dismissError}
        />
      </main>
    </div>
  );
}
