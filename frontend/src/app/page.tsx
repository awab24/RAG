"use client";

import { useEffect, useState } from "react";
import { useChat } from "@/lib/useChat";
import { useFiles } from "@/lib/useFiles";
import { Sidebar } from "@/components/Sidebar";
import { ChatArea } from "@/components/ChatArea";
import { MobileHeader } from "@/components/MobileHeader";
import { AuthPage, type AuthUser } from "@/components/AuthPage";
import type { Conversation, Message } from "@/lib/types";

const AUTH_STORAGE_KEY = "rag-lmx-auth-user";
const CONVERSATION_API_URL =
  process.env.NEXT_PUBLIC_CONVERSATION_API_URL || "http://localhost:5000/api/conversations";

export default function Home() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    const storedUser = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    }
    setAuthChecked(true);
  }, []);

  function handleAuthenticated(nextUser: AuthUser) {
    setUser(nextUser);
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextUser));
  }

  function handleLogout() {
    setUser(null);
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  }

  if (!authChecked) {
    return <div className="h-full bg-[#f0f0f3]" />;
  }

  if (!user) {
    return <AuthPage onAuthenticated={handleAuthenticated} />;
  }

  return <AuthenticatedApp user={user} onLogout={handleLogout} />;
}

interface AuthenticatedAppProps {
  user: AuthUser;
  onLogout: () => void;
}

function conversationTitle(messages: Message[]) {
  const firstUserMessage = messages.find((message) => message.role === "user" && message.content.trim());
  return firstUserMessage?.content.trim().slice(0, 80) || "New chat";
}

function savableMessages(messages: Message[]) {
  return messages
    .filter((message) => !message.isStreaming)
    .map(({ isStreaming, ...message }) => message);
}

function AuthenticatedApp({ user, onLogout }: AuthenticatedAppProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isRestoringConversation, setIsRestoringConversation] = useState(true);

  const { messages, isStreaming, sendMessage, clearMessages, replaceMessages } = useChat(user.id);
  const { files, isUploading, isIngesting, ingestMessage, error, uploadFiles, deleteFile } = useFiles(user.id);

  useEffect(() => {
    let cancelled = false;

    async function loadConversations() {
      setIsRestoringConversation(true);

      try {
        const response = await fetch(`${CONVERSATION_API_URL}?userId=${encodeURIComponent(user.id)}`);
        if (!response.ok) throw new Error("Could not load conversations.");

        const loadedConversations: Conversation[] = await response.json();
        if (cancelled) return;

        setConversations(loadedConversations);

        const latestConversation = loadedConversations[0];
        if (latestConversation) {
          setActiveConversationId(latestConversation._id);
          replaceMessages(latestConversation.messages || []);
        } else {
          setActiveConversationId(null);
          replaceMessages([]);
        }
      } catch {
        if (!cancelled) {
          setConversations([]);
          setActiveConversationId(null);
          replaceMessages([]);
        }
      } finally {
        if (!cancelled) {
          setIsRestoringConversation(false);
        }
      }
    }

    loadConversations();

    return () => {
      cancelled = true;
    };
  }, [replaceMessages, user.id]);

  useEffect(() => {
    if (isRestoringConversation || isStreaming || messages.length === 0) return;

    const messagesToSave = savableMessages(messages);
    if (messagesToSave.length === 0) return;

    const timeoutId = window.setTimeout(async () => {
      const payload = {
        userId: user.id,
        title: conversationTitle(messagesToSave),
        messages: messagesToSave,
      };

      try {
        const response = await fetch(
          activeConversationId
            ? `${CONVERSATION_API_URL}/${activeConversationId}`
            : CONVERSATION_API_URL,
          {
            method: activeConversationId ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );

        if (!response.ok) return;

        const savedConversation: Conversation = await response.json();
        setActiveConversationId(savedConversation._id);
        setConversations((current) => {
          const withoutSaved = current.filter((conversation) => conversation._id !== savedConversation._id);
          return [savedConversation, ...withoutSaved];
        });
      } catch {
        // Keep the chat usable even if persistence is temporarily unavailable.
      }
    }, 500);

    return () => window.clearTimeout(timeoutId);
  }, [activeConversationId, isRestoringConversation, isStreaming, messages, user.id]);

  function handleNewChat() {
    setActiveConversationId(null);
    clearMessages();
  }

  function handleSelectConversation(conversation: Conversation) {
    setActiveConversationId(conversation._id);
    replaceMessages(conversation.messages || []);
    setSidebarOpen(false);
  }

  return (
    <div className="h-full flex flex-col bg-[#f0f0f3]">
      <MobileHeader onMenuToggle={() => setSidebarOpen(true)} onLogout={onLogout} messageCount={messages.length} />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar
          files={files}
          isUploading={isUploading}
          isIngesting={isIngesting}
          ingestMessage={ingestMessage}
          error={error}
          onFiles={uploadFiles}
          onDeleteFile={deleteFile}
          onNewChat={handleNewChat}
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={handleSelectConversation}
          onLogout={onLogout}
        />

        <main className="flex flex-1 min-h-0 flex-col">
          <div className="flex min-h-0 flex-1 p-4">
            <ChatArea messages={messages} isStreaming={isStreaming} onSend={sendMessage} />
          </div>
        </main>
      </div>

      {sidebarOpen && (
        <>
          <div className="md:hidden fixed inset-0 z-40 bg-black/30 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <div className="md:hidden fixed inset-y-0 left-0 z-50 flex animate-fade-in">
            <Sidebar
              files={files}
              isUploading={isUploading}
              isIngesting={isIngesting}
              ingestMessage={ingestMessage}
              error={error}
              onFiles={uploadFiles}
              onDeleteFile={deleteFile}
              onNewChat={handleNewChat}
              conversations={conversations}
              activeConversationId={activeConversationId}
              onSelectConversation={handleSelectConversation}
              onLogout={onLogout}
              onClose={() => setSidebarOpen(false)}
              isMobileOverlay
            />
          </div>
        </>
      )}
    </div>
  );
}
