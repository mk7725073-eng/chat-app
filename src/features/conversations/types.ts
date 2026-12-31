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

export interface Message {
  id: string;
  chatId: string;
  /** null for system messages */
  from: string | null;
  text: string;
  reply: string | null;
  ts: number;
}
