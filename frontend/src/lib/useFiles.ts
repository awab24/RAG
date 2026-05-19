"use client";

import { useCallback, useEffect, useState } from "react";
import type { FileInfo } from "./types";

interface BackendFile {
  name: string;
  size: number;
  ingested: boolean;
}

function detailFrom(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object" && "detail" in payload) {
    const detail = (payload as { detail?: unknown }).detail;
    if (typeof detail === "string") return detail;
  }
  return fallback;
}

function toFileInfo(file: BackendFile): FileInfo {
  return {
    name: file.name,
    size: file.size,
    status: file.ingested ? "ingested" : "uploaded",
  };
}

export function useFiles(userId: string) {
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isIngesting, setIsIngesting] = useState(false);
  const [ingestMessage, setIngestMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshFiles = useCallback(async () => {
    const response = await fetch(`/api/files?userId=${encodeURIComponent(userId)}`, { cache: "no-store" });
    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(detailFrom(payload, "Failed to load files."));
    }

    const backendFiles = Array.isArray(payload?.files) ? payload.files : [];
    setFiles(backendFiles.map(toFileInfo));
  }, [userId]);

  useEffect(() => {
    refreshFiles().catch((refreshError) => {
      setError(refreshError instanceof Error ? refreshError.message : "Failed to load files.");
    });
  }, [refreshFiles]);

  const uploadFiles = useCallback(
    async (selected: FileList | File[]) => {
      const selectedFiles = Array.from(selected);
      if (selectedFiles.length === 0 || isUploading || isIngesting) return;

      setError(null);
      setIngestMessage(null);
      setIsUploading(true);

      setFiles((current) => {
        const next = current.filter(
          (existing) => !selectedFiles.some((file) => file.name === existing.name)
        );
        return [
          ...next,
          ...selectedFiles.map((file) => ({
            name: file.name,
            size: file.size,
            status: "uploading" as const,
          })),
        ];
      });

      try {
        for (const file of selectedFiles) {
          const formData = new FormData();
          formData.append("file", file);
          formData.append("userId", userId);

          const response = await fetch("/api/upload", {
            method: "POST",
            body: formData,
          });
          const payload = await response.json().catch(() => null);

          if (!response.ok) {
            throw new Error(detailFrom(payload, `Failed to upload ${file.name}.`));
          }

          setFiles((current) =>
            current.map((item) =>
              item.name === file.name ? { ...item, status: "uploaded" } : item
            )
          );
        }

        setIsUploading(false);
        setIsIngesting(true);
        setIngestMessage("Processing uploaded documents...");
        setFiles((current) =>
          current.map((file) =>
            selectedFiles.some((selectedFile) => selectedFile.name === file.name)
              ? { ...file, status: "ingesting" }
              : file
          )
        );

        const ingestResponse = await fetch("/api/ingest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId }),
        });
        const ingestPayload = await ingestResponse.json().catch(() => null);

        if (!ingestResponse.ok) {
          throw new Error(detailFrom(ingestPayload, "Failed to ingest documents."));
        }

        setIngestMessage(
          typeof ingestPayload?.message === "string"
            ? ingestPayload.message
            : "Documents processed."
        );
        await refreshFiles();
      } catch (uploadError) {
        const message = uploadError instanceof Error ? uploadError.message : "Upload failed.";
        setError(message);
        setFiles((current) =>
          current.map((file) =>
            selectedFiles.some((selectedFile) => selectedFile.name === file.name)
              ? { ...file, status: "error", errorMessage: message }
              : file
          )
        );
      } finally {
        setIsUploading(false);
        setIsIngesting(false);
      }
    },
    [isIngesting, isUploading, refreshFiles, userId]
  );

  const deleteFile = useCallback(
    async (fileName: string) => {
      setError(null);

      try {
        const response = await fetch(`/api/files/${encodeURIComponent(fileName)}?userId=${encodeURIComponent(userId)}`, {
          method: "DELETE",
        });
        const payload = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(detailFrom(payload, `Failed to delete ${fileName}.`));
        }

        setIngestMessage(typeof payload?.message === "string" ? payload.message : null);
        await refreshFiles();
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : "Failed to delete file.");
      }
    },
    [refreshFiles, userId]
  );

  return {
    files,
    isUploading,
    isIngesting,
    ingestMessage,
    error,
    uploadFiles,
    deleteFile,
  };
}
