/* A whole backup, reset and import against a small stand-in for the server. */
import { beforeEach, expect, it, vi } from "vitest";
import type { Content, MessageRow, People } from "../schemas/backup";
import { contentSchema, PAGE } from "../schemas/backup";

const CODE = "my-own-code";
const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const at = (n: number) => new Date(Date.UTC(2027, 0, 1) + n).toISOString();
const [ANNA, BOB, GROUP, DM] = [1, 2, 3, 4].map(uuid);

interface Server extends People {
  messages: MessageRow[];
  files: Map<string, string>;
}
let server: Server;
let signedIn = true;
/** how many of the next requests get lost */
let lost = 0;

const reply = <T>(code: string, data: () => T) => {
  if (lost-- > 0) throw new Error("fetch failed");
  return code === CODE ? { data: data() } : { error: "Aapka code galat hai" };
};
const add = <T>(list: T[], rows: T[], key: (row: T) => string) => {
  const known = new Set(list.map(key));
  list.push(...rows.filter((r) => !known.has(key(r))));
};
const actions = {
  countsAction: vi.fn(async () =>
    reply(CODE, () => ({
      members: server.members.length,
      chats: server.chats.length,
      messages: server.messages.length,
      files: server.messages.filter((m) => m.file_path).length,
    })),
  ),
  readMessagesAction: vi.fn(async (_: string, code: string, from: number) =>
    reply(code, () => server.messages.slice(from, from + PAGE)),
  ),
  readPeopleAction: vi.fn(async (_: string, code: string) =>
    reply(code, () => structuredClone({ ...server, files: undefined })),
  ),
  readFilesAction: vi.fn(async (_: string, code: string, paths: string[]) =>
    reply(code, () => paths.map((p) => (server.files.has(p) ? p : null))),
  ),
  importRowsAction: vi.fn(
    async (
      _: string,
      code: string,
      part: { table: string; rows: Record<string, string>[] },
    ) =>
      reply(code, () => {
        const [list, key] = {
          profiles: [server.members, ["id"]],
          chats: [server.chats, ["id"]],
          chat_members: [server.chatMembers, ["chat_id", "user_id"]],
          messages: [server.messages, ["id"]],
        }[part.table] as [Record<string, string>[], string[]];
        add(list, part.rows, (row) => key.map((k) => row[k]).join());
        return true;
      }),
  ),
  importFilesAction: vi.fn(
    async (_: string, code: string, files: { id: string; path: string }[]) =>
      reply(code, () =>
        files.map(({ id, path }) =>
          server.files.has(path) || server.messages.some((m) => m.id === id)
            ? null
            : path,
        ),
      ),
  ),
  resetAction: vi.fn(),
};
const saveAs = vi.fn();
vi.mock("./backup-actions", () => actions);
vi.mock("@/lib/supabase/client", () => ({
  session: () => (signedIn ? { token: "token" } : null),
}));
vi.mock("@/features/conversations/services/chat-store", () => ({
  chatStore: { refresh: async () => {}, catchUp: () => {} },
}));
vi.mock("@/features/messages/services/file-service", () => ({ saveAs }));

const message = (n: number, more: Partial<MessageRow> = {}): MessageRow => ({
  id: uuid(1000 + n),
  chat_id: GROUP,
  sender_id: ANNA,
  text: `message ${n}`,
  reply_to: null,
  created_at: at(n),
  deleted_at: null,
  file_path: null,
  file_name: null,
  file_type: null,
  file_size: null,
  ...more,
});
const withFile = (n: number, body: string) => {
  const path = `${GROUP}/${ANNA}/${uuid(5000 + n)}`;
  server.files.set(path, body);
  server.messages.push(
    message(n, {
      text: "",
      file_path: path,
      file_name: "a.jpg",
      file_type: "image/jpeg",
      file_size: body.length,
    }),
  );
  return path;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void) => {
    queueMicrotask(run);
    return 0;
  }) as never);
  signedIn = true;
  lost = 0;
  server = {
    members: [
      {
        id: ANNA,
        uname: "anna",
        name: "Anna",
        role: "admin",
        created_at: at(0),
      },
      { id: BOB, uname: "bob", name: "Bob", role: "member", created_at: at(0) },
    ],
    chats: [
      {
        id: GROUP,
        type: "group",
        name: "Team",
        dm_key: null,
        created_by: ANNA,
        created_at: at(0),
      },
      {
        id: DM,
        type: "dm",
        name: null,
        dm_key: `${ANNA}:${BOB}`,
        created_by: BOB,
        created_at: at(0),
      },
    ],
    chatMembers: [GROUP, DM].flatMap((chat_id) =>
      [ANNA, BOB].map((user_id) => ({ chat_id, user_id, last_read_at: at(1) })),
    ),
    messages: [
      message(1),
      message(2, { reply_to: uuid(1001), sender_id: BOB }),
    ],
    files: new Map(),
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      if (lost-- > 0) throw new Error("fetch failed");
      if (init.method !== "PUT") return new Response(server.files.get(url));
      const file = (init.body as FormData).get("") as File;
      if (server.files.has(url))
        return new Response('{"error":"Duplicate"}', { status: 400 });
      server.files.set(url, await file.text());
      return new Response("{}");
    }),
  );
});

const run = new AbortController().signal;
const service = () => import("./backup-service");
const make = async (signal = run) =>
  (await service()).makeBackup(
    { code: CODE, password: "sona-chandi" },
    signal,
    () => {},
  );
const load = async (file: Blob, code = CODE) => {
  const { openBackup, importBackup } = await service();
  const opened = await openBackup(file, "sona-chandi");
  await importBackup(opened, code, run, () => {});
  return opened;
};

it("brings everything back after a reset, and only once", async () => {
  // more than one page of messages
  for (let n = 3; n < PAGE + 20; n++) server.messages.push(message(n));
  withFile(PAGE + 20, "first photo");
  withFile(PAGE + 21, "second photo");
  const before = structuredClone(server);
  lost = 2; // the run goes on after lost requests
  const backup = await make();
  expect(backup.name).toMatch(/^puzzle-kingdom-\d{4}-\d\d-\d\d-\d{4}\.pkb$/);
  expect(backup.counts).toEqual({
    members: 2,
    chats: 2,
    messages: PAGE + 21,
    files: 2,
  });

  server = {
    members: [before.members[0]],
    chats: [],
    chatMembers: [],
    messages: [],
    files: new Map(),
  };
  await load(backup.file);
  expect(server).toEqual(before);
  await load(backup.file);
  expect(server).toEqual(before);
});

it("joins a member and a personal chat that were made again", async () => {
  const path = withFile(3, "photo");
  server.messages.push(message(4, { chat_id: DM, sender_id: BOB }));
  const { file } = await make();
  const [BOB_2, DM_2] = [uuid(22), uuid(44)];
  server = {
    members: [server.members[0], { ...server.members[1], id: BOB_2 }],
    chats: [{ ...server.chats[1], id: DM_2, dm_key: `${ANNA}:${BOB_2}` }],
    chatMembers: [],
    messages: [message(9, { chat_id: DM_2, sender_id: BOB_2 })],
    files: new Map(),
  };
  await load(file);
  await load(file);
  expect(server.members.map((m) => m.id)).toEqual([ANNA, BOB_2]);
  expect(server.chats.map((c) => c.id)).toEqual([DM_2, GROUP]);
  expect(server.chatMembers).toHaveLength(4);
  expect(server.messages.filter((m) => m.chat_id === DM_2)).toHaveLength(2);
  expect(server.messages.some((m) => m.sender_id === BOB)).toBe(false);
  expect([...server.files]).toEqual([[path, "photo"]]);
});

it("puts a file under the member's new id", async () => {
  const path = withFile(3, "photo");
  const { file } = await make();
  const ANNA_2 = uuid(11);
  server = {
    members: [{ ...server.members[0], id: ANNA_2 }],
    chats: [],
    chatMembers: [],
    messages: [],
    files: new Map(),
  };
  await load(file);
  const moved = path.replace(ANNA, ANNA_2);
  expect([...server.files.keys()]).toEqual([moved]);
  expect(server.messages.at(-1)).toMatchObject({
    sender_id: ANNA_2,
    file_path: moved,
  });
  expect(server.chats[1].dm_key).toBe(
    `${BOB}:${ANNA_2}`.split(":").sort().join(":"),
  );
});

it("a file that is already gone does not stop the backup", async () => {
  server.files.delete(withFile(3, "photo"));
  const kept = withFile(4, "other");
  const backup = await make();
  expect(backup.missing).toBe(1);
  server.files.clear();
  server.messages = [];
  await load(backup.file);
  expect([...server.files]).toEqual([[kept, "other"]]);
  expect(server.messages).toHaveLength(4);
});

it("a photo deleted since the backup stays deleted", async () => {
  const path = withFile(3, "photo");
  const { file } = await make();
  server.files.delete(path);
  server.messages[2] = message(3, { text: "", deleted_at: at(9) });
  const now = structuredClone(server);
  await load(file);
  expect(server).toEqual(now);
});

it("asks for new links when the first ones have run out", async () => {
  const paths = [withFile(3, "one"), withFile(4, "two"), withFile(5, "three")];
  const real = globalThis.fetch;
  const used = new Set<string>();
  // every link works for one file only, as if the time was up after it
  let expired = false;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (expired && !used.has(url)) {
      used.add(url);
      return new Response("expired", { status: 400 });
    }
    expired = true;
    return real(url, init);
  });
  const backup = await make();
  expect(backup.missing).toBe(0);
  expect(used.size).toBe(2);

  server.files.clear();
  server.messages = [];
  [expired] = [false, used.clear()];
  await load(backup.file);
  expect([...server.files]).toEqual([
    [paths[0], "one"],
    [paths[1], "two"],
    [paths[2], "three"],
  ]);
  expect(used.size).toBe(2);
});

it("an upload whose answer got lost is not an error", async () => {
  const path = withFile(3, "photo");
  const { file } = await make();
  server.files.clear();
  server.messages = [];
  const real = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    await real(url, init);
    throw new Error("fetch failed");
  });
  await load(file);
  expect([...server.files]).toEqual([[path, "photo"]]);
});

it("a file deleted while the backup runs counts as missing", async () => {
  const path = withFile(3, "photo");
  vi.stubGlobal("fetch", async () => {
    server.files.delete(path);
    return new Response("gone", { status: 400 });
  });
  expect((await make()).missing).toBe(1);
});

it("a damaged download makes no backup", async () => {
  const path = withFile(3, "whole photo");
  server.files.set(path, "half");
  await expect(make()).rejects.toThrow("Backup sahi nahi bana");
});

it("says so when the code or the password is wrong", async () => {
  const { makeBackup, openBackup } = await service();
  await expect(
    makeBackup({ code: "nope", password: "sona-chandi" }, run, () => {}),
  ).rejects.toThrow("Aapka code galat hai");
  const { file } = await make();
  await expect(openBackup(file, "other")).rejects.toThrow("password galat");
  actions.importRowsAction.mockClear();
  await expect(load(file, "nope")).rejects.toThrow("Aapka code galat hai");
  expect(actions.importRowsAction).not.toHaveBeenCalled();
});

it("stops when it is cancelled, and saves nothing after a lock", async () => {
  const stop = new AbortController();
  actions.readMessagesAction.mockImplementationOnce(async () => {
    stop.abort();
    return { data: [] };
  });
  await expect(make(stop.signal)).rejects.toThrow();
  expect(actions.readPeopleAction).not.toHaveBeenCalled();

  const { saveBackup } = await service();
  const backup = await make();
  signedIn = false;
  saveBackup(backup);
  expect(saveAs).not.toHaveBeenCalled();
  signedIn = true;
  saveBackup(backup);
  expect(saveAs).toHaveBeenCalledWith(backup.file, backup.name);
});

it("a reset whose answer got lost is not sent again", async () => {
  const { resetAll } = await service();
  actions.resetAction.mockRejectedValue(new Error("fetch failed"));
  await expect(
    resetAll(CODE, { backup: null, testTeam: true }),
  ).rejects.toThrow("shayad reset ho chuka hai");
  expect(actions.resetAction).toHaveBeenCalledOnce();
});

it("splits rows into requests small enough for the server", async () => {
  const { chunks } = await service();
  const long = Array.from({ length: 200 }, () => "क".repeat(4000));
  const parts = [...chunks(long)];
  expect(parts.flat()).toEqual(long);
  for (const part of parts)
    expect(new TextEncoder().encode(JSON.stringify(part)).length).toBeLessThan(
      700_000,
    );
  expect([...chunks(Array(1001).fill("x"))].map((c) => c.length)).toEqual([
    500, 500, 1,
  ]);
  expect([...chunks([])]).toEqual([]);
});

it("refuses a backup whose rows do not fit together", () => {
  const good = (): Content => ({
    version: 1,
    createdAt: at(0),
    members: server.members,
    chats: server.chats,
    chatMembers: server.chatMembers,
    messages: server.messages,
  });
  const ok = (change: Partial<Content>) =>
    contentSchema.safeParse({ ...good(), ...change }).success;
  const path = (p: string) => ({
    messages: [
      message(1, {
        file_path: p,
        file_name: "a",
        file_type: "a/b",
        file_size: 1,
      }),
    ],
  });
  expect(ok({})).toBe(true);
  expect(ok(path(`${GROUP}/${ANNA}/${uuid(7)}`))).toBe(true);
  // somebody else's folder, another chat, and a way out of the folder
  expect(ok(path(`${GROUP}/${BOB}/${uuid(7)}`))).toBe(false);
  expect(ok(path(`${DM}/${ANNA}/${uuid(7)}`))).toBe(false);
  expect(ok(path(`${GROUP}/${ANNA}/../${uuid(7)}`))).toBe(false);
  expect(ok(path(`${GROUP}/${ANNA}/x`))).toBe(false);
  // twice the same row, and rows that point at nothing
  expect(ok({ messages: [message(1), message(1)] })).toBe(false);
  expect(ok({ messages: [message(1, { reply_to: uuid(9) })] })).toBe(false);
  expect(ok({ messages: [message(1, { sender_id: uuid(9) })] })).toBe(false);
  expect(ok({ members: [] })).toBe(false);
  // a third person in somebody's personal chat
  const eve = { ...server.members[1], id: uuid(9), uname: "eve" };
  const members = [...server.members, eve];
  const joins = (chat_id: string) => ({
    members,
    chatMembers: [{ chat_id, user_id: eve.id, last_read_at: at(0) }],
  });
  expect(ok(joins(GROUP))).toBe(true);
  expect(ok(joins(DM))).toBe(false);
  expect(ok({ version: 2 as 1 })).toBe(false);
});
