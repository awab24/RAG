"use client";

import { useCallback, useState } from "react";
import type { Message, Source } from "./types";

const SOURCES_MARKER = "\n\n__sources__:";

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function sourceName(path: string) {
  return path.split(/[\\/]/).pop() || path;
}

function normalizeSources(value: unknown): Source[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((source): source is { path: string; page?: number | null; name?: string } => {
      return Boolean(source) && typeof source === "object" && typeof source.path === "string";
    })
    .map((source) => ({
      path: source.path,
      name: source.name ?? sourceName(source.path),
      page: source.page ?? null,
    }));
}

function parseSources(raw: string): { content: string; sources: Source[] } {
  const markerIndex = raw.lastIndexOf(SOURCES_MARKER);
  if (markerIndex === -1) {
    return { content: raw, sources: [] };
  }

  const content = raw.slice(0, markerIndex);
  const sourcePayload = raw.slice(markerIndex + SOURCES_MARKER.length).trim();

  try {
    const parsed = JSON.parse(sourcePayload);
    return { content, sources: normalizeSources(parsed) };
  } catch {
    return { content: raw, sources: [] };
  }
}

export function useChat(userId: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const clearMessages = useCallback(() => {
    setMessages([]);
  }, []);

  const replaceMessages = useCallback((nextMessages: Message[]) => {
    setMessages(nextMessages);
  }, []);

  const sendMessage = useCallback(async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || isStreaming) return;

    const userMessage: Message = {
      id: createId(),
      role: "user",
      content: trimmed,
    };
    const assistantId = createId();

    setMessages((current) => [
      ...current,
      userMessage,
      { id: assistantId, role: "assistant", content: "", isStreaming: true },
    ]);
    setIsStreaming(true);

    let accumulated = "";

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, userId }),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.detail ?? "Failed to send message.");
      }

      if (!response.body) {
        throw new Error("No response stream returned.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        accumulated += decoder.decode(value, { stream: true });
        const { content } = parseSources(accumulated);

        setMessages((current) =>
          current.map((message) =>
            message.id === assistantId ? { ...message, content } : message
          )
        );
      }

      accumulated += decoder.decode();
      const { content, sources } = parseSources(accumulated);

      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId
            ? { ...message, content, sources, isStreaming: false }
            : message
        )
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something went wrong.";
      setMessages((current) =>
        current.map((item) =>
          item.id === assistantId
            ? { ...item, content: "", error: message, isStreaming: false }
            : item
        )
      );
    } finally {
      setIsStreaming(false);
    }
  }, [isStreaming, userId]);

  return { messages, isStreaming, sendMessage, clearMessages, replaceMessages };
}
