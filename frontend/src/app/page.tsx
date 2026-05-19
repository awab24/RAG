"use client";

import { useEffect, useState } from "react";
import { useChat } from "@/lib/useChat";
import { useFiles } from "@/lib/useFiles";
import { Sidebar } from "@/components/Sidebar";
import { ChatArea } from "@/components/ChatArea";
import { MobileHeader } from "@/components/MobileHeader";
import { AuthPage, type AuthUser } from "@/components/AuthPage";

const AUTH_STORAGE_KEY = "rag-lmx-auth-user";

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

  return <AuthenticatedApp onLogout={handleLogout} />;
}

interface AuthenticatedAppProps {
  onLogout: () => void;
}

function AuthenticatedApp({ onLogout }: AuthenticatedAppProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const { messages, isStreaming, sendMessage, clearMessages } = useChat();
  const { files, isUploading, isIngesting, ingestMessage, error, uploadFiles, deleteFile } = useFiles();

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
          onNewChat={clearMessages}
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
              onNewChat={clearMessages}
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
