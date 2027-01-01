export interface User {
  id: string;
  uname: string;
  name: string;
  role: "admin" | "member";
  active: boolean;
  mustChange: boolean;
}

export interface Chat {
  id: string;
  type: "dm" | "group";
  name: string | null;
  createdBy: string;
  created: number;
  /** user id -> when they last read this chat */
  members: Record<string, number>;
}

export interface FileInfo {
  name: string;
  /** MIME type */
  type: string;
  size: number;
}

export interface Message {
  id: string;
  chatId: string;
  /** null for system messages */
  from: string | null;
  /** may be empty when there is a file */
  text: string;
  file: FileInfo | null;
  /** deleted for everyone: only its place in the chat is left */
  deleted: boolean;
  reply: string | null;
  ts: number;
}
