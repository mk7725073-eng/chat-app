/* In-memory cache of the signed-in member's chats. Reads are synchronous; writes go to Supabase. */
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { session, supabase } from "@/lib/supabase/client";
import type { Chat, Message, User } from "../types";

interface State {
  myId: string | null;
  users: User[];
  chats: Chat[];
  messages: Record<string, Message[]>;
}

const EMPTY: State = { myId: null, users: [], chats: [], messages: {} };
let state = EMPTY;
let channel: RealtimeChannel | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
// bumps on stop(), so a slow request cannot refill a locked store
let generation = 0;
// refreshes overlap; an older answer must not replace a newer one
let asked = 0;
let applied = 0;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  for (const l of listeners) l();
}

async function refresh() {
  const run = generation;
  const order = ++asked;
  const db = supabase();
  const myId = session()?.userId;
  if (!myId) throw new Error("Not signed in");
  const [users, chats, members] = await Promise.all([
    db.from("profiles").select("*").order("name"),
    db.from("chats").select("*"),
    db.from("chat_members").select("*"),
  ]);
  // ponytail: one request per chat, newest 200 each; add paging when history or chat count outgrows it
  const histories = await Promise.all(
    (chats.data ?? []).map((c) =>
      db
        .from("messages")
        .select("*")
        .eq("chat_id", c.id)
        .order("created_at", { ascending: false })
        .limit(200),
    ),
  );
  const error =
    users.error ??
    chats.error ??
    members.error ??
    histories.find((h) => h.error)?.error;
  if (error) throw error;
  if (run !== generation || order < applied) return;
  applied = order;

  const byChat: Record<string, Message[]> = {};
  for (const m of histories.flatMap((h) => [...(h.data ?? [])].reverse())) {
    byChat[m.chat_id] ??= [];
    byChat[m.chat_id].push({
      id: m.id,
      chatId: m.chat_id,
      from: m.sender_id,
      text: m.text,
      file: m.file_path && {
        name: m.file_name,
        type: m.file_type,
        size: m.file_size,
      },
      deleted: m.deleted_at !== null,
      reply: m.reply_to,
      ts: Date.parse(m.created_at),
    });
  }
  set({
    myId,
    users: (users.data ?? []).map((u) => ({
      id: u.id,
      uname: u.uname,
      name: u.name,
      role: u.role,
      active: u.active,
      mustChange: u.must_change,
    })),
    chats: (chats.data ?? []).map((c) => ({
      id: c.id,
      type: c.type,
      name: c.name,
      createdBy: c.created_by,
      created: Date.parse(c.created_at),
      members: Object.fromEntries(
        (members.data ?? [])
          .filter((m) => m.chat_id === c.id)
          .map((m) => [m.user_id, Date.parse(m.last_read_at)]),
      ),
    })),
    messages: byChat,
  });
}

// one reload per 150ms of changes. Not a debounce: with many people active the
// events never pause, and the reload would be put off again and again.
const scheduleRefresh = () => {
  timer ??= setTimeout(() => {
    timer = undefined;
    refresh().catch(() => {});
  }, 150);
};

function stop() {
  generation++;
  clearTimeout(timer);
  timer = undefined;
  if (channel) supabase().removeChannel(channel);
  channel = null;
  set(EMPTY);
}

function connect() {
  channel = supabase().channel("chat");
  for (const table of ["profiles", "chats", "chat_members", "messages"]) {
    channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table },
      scheduleRefresh,
    );
  }
  // catch up on anything that changed while the channel was connecting
  channel.subscribe((status) => {
    if (status === "SUBSCRIBED") scheduleRefresh();
  });
}

async function start() {
  stop();
  await refresh();
  connect();
}

/** The server closes a channel whose token ran out, as on a sleeping device. */
function reconnect() {
  if (channel?.state !== "closed") return;
  supabase().removeChannel(channel);
  connect();
}

const messagesIn = (chatId: string): Message[] => state.messages[chatId] ?? [];
const user = (id: string) => state.users.find((u) => u.id === id);

export const chatStore = {
  start,
  stop,
  reconnect,
  refresh,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  snapshot: () => state,
  myId: () => state.myId,
  user,
  me: () => (state.myId ? user(state.myId) : undefined),
  users: () => state.users,
  chats: () => state.chats.filter((c) => state.myId && state.myId in c.members),
  messages: messagesIn,
  unreadIn(chatId: string) {
    const mine =
      state.chats.find((c) => c.id === chatId)?.members[state.myId ?? ""] ?? 0;
    return messagesIn(chatId).filter(
      (m) => m.from && m.from !== state.myId && m.ts > mine,
    ).length;
  },
};

export const useChatState = () =>
  useSyncExternalStore(chatStore.subscribe, chatStore.snapshot);
