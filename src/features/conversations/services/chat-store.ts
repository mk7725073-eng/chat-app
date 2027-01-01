/* In-memory cache of the signed-in member's chats. Reads are synchronous; writes go to Supabase. */
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { session, supabase } from "@/lib/supabase/client";
import type { Message } from "../types";
import {
  applyMember,
  applyMessages,
  applyOlder,
  applySync,
  applyUser,
  EMPTY,
  type MemberRow,
  type MessageRow,
  PAGE,
  type State,
  type SyncRows,
  type UserRow,
} from "./chat-merge";

const RETRY_MS = 3000;

let state = EMPTY;
let channel: RealtimeChannel | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
// bumps on stop(), so a slow request cannot refill a locked store
let generation = 0;
// loads overlap; an older answer must not replace a newer one
let asked = 0;
let applied = 0;
// counts live changes to names and members, which a full load replaces
let people = 0;
const loading = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

function set(next: State) {
  if (next === state) return;
  state = next;
  for (const l of listeners) l();
}

/** Loads everything: at the start, and whenever changes may have been missed. */
async function refresh() {
  const run = generation;
  const order = ++asked;
  const peopleBefore = people;
  const myId = session()?.userId;
  if (!myId) throw new Error("Not signed in");
  const { data, error } = await supabase().rpc("chat_sync");
  if (error) throw error;
  if (run !== generation || order < applied) return;
  applied = order;
  set(applySync(state, myId, data as SyncRows));
  // this answer may be older than a change that came in while it was on its way
  if (people !== peopleBefore) scheduleRefresh();
}

/** One load per moment, however many changes ask for it, and again until it works. */
function scheduleRefresh(wait = 150) {
  timer ??= setTimeout(() => {
    timer = undefined;
    const run = generation;
    refresh().catch(() => {
      if (run === generation) scheduleRefresh(RETRY_MS);
    });
  }, wait);
}

/** Puts one changed row in place, or loads again when that is not enough. */
function patch(change: (now: State) => State | null) {
  if (!state.myId) return;
  const next = change(state);
  if (next) set(next);
  else scheduleRefresh();
}

function stop() {
  generation++;
  clearTimeout(timer);
  timer = undefined;
  loading.clear();
  if (channel) supabase().removeChannel(channel);
  channel = null;
  set(EMPTY);
}

function connect() {
  const schema = "public";
  const live = supabase().channel("chat");
  channel = live;
  const onRow = <Row>(
    table: string,
    apply: (now: State, row: Row) => State | null,
  ) =>
    live.on("postgres_changes", { event: "*", schema, table }, (change) => {
      // a refused or cut-off row comes without its data
      const whole =
        change.eventType !== "DELETE" &&
        !change.errors?.length &&
        Object.keys(change.new).length > 0;
      const joined = table === "chat_members" && change.eventType === "INSERT";
      if (joined || table === "profiles") people++;
      if (whole) patch((now) => apply(now, change.new as Row));
      else scheduleRefresh();
    });
  onRow<UserRow>("profiles", applyUser);
  onRow<MemberRow>("chat_members", applyMember);
  onRow<MessageRow>("messages", (now, row) => applyMessages(now, [row]));
  live.on("postgres_changes", { event: "*", schema, table: "chats" }, () =>
    scheduleRefresh(),
  );
  // catch up on anything that changed while the channel was not connected
  live.subscribe((status) => {
    if (status === "SUBSCRIBED") scheduleRefresh();
  });
}

async function start() {
  stop();
  const run = generation;
  await refresh();
  if (run === generation) connect();
}

/** The server closes a channel whose token ran out, as on a sleeping device. */
function reconnect() {
  if (channel?.state !== "closed") return;
  supabase().removeChannel(channel);
  connect();
}

/** Loads the messages before the oldest one known. */
function loadOlder(chatId: string) {
  const known = loading.get(chatId);
  if (known) return known;
  const first = messagesIn(chatId)[0];
  if (!first || !state.older[chatId]) return Promise.resolve();
  const run = generation;
  const page = (async () => {
    const { data, error } = await supabase()
      .from("messages")
      .select("*")
      .eq("chat_id", chatId)
      // our times are cut to the millisecond; the overlap is dropped again
      .lt("created_at", new Date(first.ts + 1).toISOString())
      .order("created_at", { ascending: false })
      .limit(PAGE);
    if (error) throw error;
    // a full load may have moved the start of the list in the meantime
    if (run === generation && messagesIn(chatId)[0]?.id === first.id)
      set(applyOlder(state, chatId, data));
  })().finally(() => {
    if (run === generation) loading.delete(chatId);
  });
  loading.set(chatId, page);
  return page;
}

const messagesIn = (chatId: string): Message[] => state.messages[chatId] ?? [];
const user = (id: string) => state.users.find((u) => u.id === id);

export const chatStore = {
  start,
  stop,
  reconnect,
  refresh,
  /** For a page that was out of sight, whose live channel may have slept. */
  catchUp: () => {
    if (state.myId) scheduleRefresh();
  },
  loadOlder,
  hasOlder: (chatId: string) => !!state.older[chatId],
  /** Shows a message the database has just confirmed, without waiting for the live channel. */
  addMessage: (row: MessageRow) => patch((now) => applyMessages(now, [row])),
  /** Messages up to this one count as read. */
  readUpTo(last: Message) {
    const { myId } = state;
    if (myId)
      patch((now) =>
        applyMember(now, {
          chat_id: last.chatId,
          user_id: myId,
          last_read_at: new Date(last.ts).toISOString(),
        }),
      );
  },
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
      (m) => m.from && m.from !== state.myId && !m.deleted && m.ts > mine,
    ).length;
  },
};

export const useChatState = () =>
  useSyncExternalStore(chatStore.subscribe, chatStore.snapshot);
