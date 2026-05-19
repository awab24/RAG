export interface Source {
  name: string;
  path: string;
  page?: number | null;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  isStreaming?: boolean;
  error?: string;
}

export interface FileInfo {
  name: string;
  size: number;
  status: "uploading" | "uploaded" | "ingesting" | "ingested" | "error";
  errorMessage?: string;
}

export interface Conversation {
  _id: string;
  user: string;
  title: string;
  messages: Message[];
  createdAt: string;
  updatedAt: string;
}
