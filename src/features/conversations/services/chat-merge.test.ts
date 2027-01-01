import { describe, expect, it } from "vitest";
import {
  applyMember,
  applyMessages,
  applyOlder,
  applySync,
  applyUser,
  EMPTY,
  type MessageRow,
  PAGE,
  type State,
  type SyncRows,
  type UserRow,
} from "./chat-merge";

const at = (second: number) => new Date(1_800_000_000_000 + second * 1000);
const message = (n: number, more: Partial<MessageRow> = {}): MessageRow => ({
  id: `m${n}`,
  chat_id: "c",
  sender_id: "bob",
  text: `text ${n}`,
  reply_to: null,
  created_at: at(n).toISOString(),
  deleted_at: null,
  file_path: null,
  file_name: null,
  file_type: null,
  file_size: null,
  ...more,
});
const range = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, i) => message(from + i));
const user = (id: string, more: Partial<UserRow> = {}): UserRow => ({
  id,
  uname: id,
  name: id,
  role: "member",
  active: true,
  must_change: false,
  ...more,
});
const rows = (messages: MessageRow[]): SyncRows => ({
  users: [user("me"), user("bob")],
  chats: [
    {
      id: "c",
      type: "dm",
      name: null,
      created_by: "me",
      created_at: at(0).toISOString(),
    },
  ],
  members: ["me", "bob"].map((user_id) => ({
    chat_id: "c",
    user_id,
    last_read_at: at(0).toISOString(),
  })),
  messages,
});
const load = (messages: MessageRow[], old = EMPTY) =>
  applySync(old, "me", rows(messages));
const ids = (state: State | null) => state?.messages.c.map((m) => m.id);

describe("full load", () => {
  it("keeps what arrived while it was on its way", () => {
    const live = applyMessages(load([message(1)]), [message(3)]) as State;
    expect(ids(load([message(1), message(2)], live))).toEqual([
      "m1",
      "m2",
      "m3",
    ]);
  });
  it("does not undo a read that is newer than the answer", () => {
    const read = applyMember(load([message(1)]), {
      chat_id: "c",
      user_id: "me",
      last_read_at: at(9).toISOString(),
    }) as State;
    const [chat] = load([message(1)], read).chats;
    expect(chat.members.me).toBe(at(9).getTime());
  });
  it("leaves no hidden hole after a long break", () => {
    const old = load(range(0, 50));
    const next = load(range(100, 100 + PAGE), old);
    expect(ids(next)?.[0]).toBe("m100");
    expect(next.older.c).toBe(true);
  });
  it("finds the hole even when a live message came before the answer", () => {
    const old = load(range(0, 50));
    const live = applyMessages(old, [message(99 + PAGE)]) as State;
    const next = load(range(100, 100 + PAGE), live);
    expect(ids(next)?.[0]).toBe("m100");
    expect(next.older.c).toBe(true);
  });
  it("offers older messages in a chat that was empty before", () => {
    expect(load(range(0, PAGE), load([])).older.c).toBe(true);
  });
  it("keeps older pages that were already read in", () => {
    const first = load(range(200, 200 + PAGE));
    expect(first.older.c).toBe(true);
    const all = applyOlder(first, "c", range(150, 200).reverse());
    expect(all.messages.c).toHaveLength(50 + PAGE);
    expect(all.older.c).toBe(false);
    const again = load(range(210, 210 + PAGE), all);
    expect(ids(again)?.[0]).toBe("m150");
    expect(again.older.c).toBe(false);
  });
  it("forgets chats that are no longer there", () => {
    const empty = { users: [], chats: [], members: [], messages: [] };
    expect(applySync(load([message(1)]), "me", empty).messages).toEqual({});
  });
});

describe("one changed row", () => {
  it("puts a late message in its place, once", () => {
    const state = load([message(1), message(3)]);
    const next = applyMessages(state, [message(2)]);
    expect(ids(next)).toEqual(["m1", "m2", "m3"]);
    expect(applyMessages(next as State, [message(2)])).toBe(next);
  });
  it("never brings a deleted message back", () => {
    const gone = message(1, { text: "", deleted_at: at(5).toISOString() });
    const deleted = applyMessages(load([message(1)]), [gone]) as State;
    expect(deleted.messages.c[0]).toMatchObject({ deleted: true, text: "" });
    expect(load([message(1)], deleted).messages.c[0].deleted).toBe(true);
  });
  it("leaves untouched messages the same objects", () => {
    const state = load([message(1)]);
    const next = applyMessages(state, [message(2)]) as State;
    expect(next.messages.c[0]).toBe(state.messages.c[0]);
  });
  it("asks for a full load when the chat is not known", () => {
    const state = load([]);
    expect(applyMessages(state, [message(1, { chat_id: "x" })])).toBeNull();
    const member = { user_id: "me", last_read_at: at(1).toISOString() };
    expect(applyMember(state, { ...member, chat_id: "x" })).toBeNull();
  });
  it("adds and updates people", () => {
    const state = load([]);
    const cara = applyUser(state, user("cara")) as State;
    expect(cara.users.map((u) => u.id)).toEqual(["bob", "cara", "me"]);
    const off = applyUser(cara, user("bob", { active: false })) as State;
    expect(off.users[0].active).toBe(false);
    expect(off.users).toHaveLength(3);
    // my own first code change opens my chats
    expect(applyUser(state, user("me", { must_change: true }))).toBeNull();
  });
});
