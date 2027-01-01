/* Turns database rows into the chat state. Pure: no requests, no clock. */
import type { Chat, Message, User } from "../types";

/** How many messages one load brings, per chat. */
export const PAGE = 200;

export interface State {
  myId: string | null;
  users: User[];
  chats: Chat[];
  /** oldest first */
  messages: Record<string, Message[]>;
  /** chats that may have older messages than the ones loaded */
  older: Record<string, boolean>;
}

export const EMPTY: State = {
  myId: null,
  users: [],
  chats: [],
  messages: {},
  older: {},
};

export interface UserRow {
  id: string;
  uname: string;
  name: string;
  role: User["role"];
  active: boolean;
  must_change: boolean;
}
export interface ChatRow {
  id: string;
  type: Chat["type"];
  name: string | null;
  created_by: string;
  created_at: string;
}
export interface MemberRow {
  chat_id: string;
  user_id: string;
  last_read_at: string;
}
export interface MessageRow {
  id: string;
  chat_id: string;
  sender_id: string | null;
  text: string;
  reply_to: string | null;
  created_at: string;
  deleted_at: string | null;
  file_path: string | null;
  file_name: string | null;
  file_type: string | null;
  file_size: number | null;
}
/** What chat_sync() answers. */
export interface SyncRows {
  users: UserRow[];
  chats: ChatRow[];
  members: MemberRow[];
  messages: MessageRow[];
}

const toUser = (u: UserRow): User => ({
  id: u.id,
  uname: u.uname,
  name: u.name,
  role: u.role,
  active: u.active,
  mustChange: u.must_change,
});

const toMessage = (m: MessageRow): Message => ({
  id: m.id,
  chatId: m.chat_id,
  from: m.sender_id,
  text: m.text,
  file: m.file_path
    ? {
        name: m.file_name ?? "",
        type: m.file_type ?? "",
        size: m.file_size ?? 0,
      }
    : null,
  deleted: m.deleted_at !== null,
  reply: m.reply_to,
  ts: Date.parse(m.created_at),
});

// Map.groupBy is missing on phones a few years old
function groupBy<T>(list: T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of list) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

const byName = (a: User, b: User) => a.name.localeCompare(b.name);

/**
 * Both lists in order of time, each message once. The only change a message can
 * go through is being deleted, so a deleted one is never undone by a late answer.
 * Messages that did not change stay the same objects.
 */
export function mergeMessages(old: Message[], incoming: Message[]) {
  const all = new Map(old.map((m) => [m.id, m]));
  let changed = false;
  for (const m of incoming) {
    const known = all.get(m.id);
    if (known && (known.deleted || !m.deleted)) continue;
    all.set(m.id, m);
    changed = true;
  }
  return changed ? [...all.values()].sort((a, b) => a.ts - b.ts) : old;
}

/** The state after a full load; nothing that arrived in the meantime is lost. */
export function applySync(old: State, myId: string, rows: SyncRows): State {
  const messages: State["messages"] = {};
  const older: State["older"] = {};
  const fresh = groupBy(rows.messages.map(toMessage), (m) => m.chatId);
  const before = new Map(old.chats.map((c) => [c.id, c]));
  const members = groupBy(rows.members, (m) => m.chat_id);
  for (const { id } of rows.chats) {
    const page = fresh.get(id) ?? [];
    const known = old.messages[id] ?? [];
    const first = page[0];
    const full = page.length >= PAGE;
    // after a long break a full page may not reach back to what was known;
    // keeping both would hide the hole between them
    const joined = !full || known.some((m) => m.id === first.id);
    const kept = joined ? known : known.filter((m) => m.ts >= first.ts);
    messages[id] = mergeMessages(kept, page);
    older[id] = full && (joined ? (old.older[id] ?? true) : true);
  }
  return {
    myId,
    users: rows.users.map(toUser).sort(byName),
    chats: rows.chats.map((c) => ({
      id: c.id,
      type: c.type,
      name: c.name,
      createdBy: c.created_by,
      created: Date.parse(c.created_at),
      members: Object.fromEntries(
        (members.get(c.id) ?? []).map((m) => [
          m.user_id,
          Math.max(
            Date.parse(m.last_read_at),
            before.get(c.id)?.members[m.user_id] ?? 0,
          ),
        ]),
      ),
    })),
    messages,
    older,
  };
}

/* One changed row. Null: it belongs to something not loaded yet, load again. */

export function applyMessages(state: State, rows: MessageRow[]): State | null {
  let messages = state.messages;
  for (const [id, list] of groupBy(rows.map(toMessage), (m) => m.chatId)) {
    const known = messages[id];
    if (!known) return null;
    const next = mergeMessages(known, list);
    if (next !== known) messages = { ...messages, [id]: next };
  }
  return messages === state.messages ? state : { ...state, messages };
}

/** A page of older messages for one chat. */
export function applyOlder(
  state: State,
  chatId: string,
  rows: MessageRow[],
): State {
  const next = applyMessages(state, rows) ?? state;
  return {
    ...next,
    older: { ...next.older, [chatId]: rows.length >= PAGE },
  };
}

/** A new member of a chat, or one who has read further. */
export function applyMember(state: State, row: MemberRow): State | null {
  const chat = state.chats.find((c) => c.id === row.chat_id);
  if (!chat) return null;
  const readAt = Date.parse(row.last_read_at);
  if ((chat.members[row.user_id] ?? -1) >= readAt) return state;
  return {
    ...state,
    chats: state.chats.map((c) =>
      c === chat
        ? { ...c, members: { ...c.members, [row.user_id]: readAt } }
        : c,
    ),
  };
}

export function applyUser(state: State, row: UserRow): State | null {
  const user = toUser(row);
  const known = state.users.find((u) => u.id === user.id);
  // my own new code opens the chats
  if (user.id === state.myId && known?.mustChange !== user.mustChange)
    return null;
  const others = state.users.filter((u) => u !== known);
  return { ...state, users: [...others, user].sort(byName) };
}
