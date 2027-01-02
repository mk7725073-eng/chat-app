import { beforeEach, expect, it, vi } from "vitest";
import * as actions from "./backup-actions";

const checkCode = vi.fn();
const requireUser = vi.fn();
const rpc = vi.fn();
const remove = vi.fn();
const from = vi.fn();
const makeTestTeam = vi.fn();
const admin = { rpc, from, storage: { from: () => ({ remove }) } };
vi.mock("@/features/auth/services/check-code", () => ({
  checkCode: (...args: unknown[]) => checkCode(...args),
}));
vi.mock("@/lib/supabase/admin", () => ({
  requireUser: (...args: unknown[]) => requireUser(...args),
}));
vi.mock("./test-team", () => ({
  makeTestTeam: (...args: unknown[]) => makeTestTeam(...args),
}));

const ID = "00000000-0000-4000-8000-000000000001";
const PATH = `${ID}/${ID}/${ID}`;
const reset = (code = "right", testTeam = false) =>
  actions.resetAction("token", code, { backup: null, testTeam });
const guarded = {
  readMessagesAction: (code) => actions.readMessagesAction("token", code, 0),
  readPeopleAction: (code) => actions.readPeopleAction("token", code),
  readFilesAction: (code) => actions.readFilesAction("token", code, [PATH]),
  importFilesAction: (code) =>
    actions.importFilesAction("token", code, [{ id: ID, path: PATH }]),
  importRowsAction: (code) =>
    actions.importRowsAction("token", code, { table: "messages", rows: [] }),
  resetAction: (code) => reset(code),
} satisfies Record<string, (code: string) => Promise<unknown>>;

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  requireUser.mockResolvedValue({
    admin,
    id: ID,
    uname: "anna",
    mustChange: false,
  });
  checkCode.mockImplementation(async (_, code) =>
    code === "right" ? ID : null,
  );
});

it("only the counts can be had without the code", () => {
  // a new action has to be added above, or here
  expect([...Object.keys(guarded), "countsAction"].sort()).toEqual(
    Object.keys(actions).sort(),
  );
});

it.each(
  Object.entries(guarded),
)("%s needs an admin with the right code", async (_, call) => {
  expect(await call("wrong")).toEqual({ error: expect.any(String) });
  await expect(call("")).rejects.toThrow();
  requireUser.mockResolvedValue({ admin, id: ID, mustChange: true });
  await expect(call("right")).rejects.toThrow("Not allowed");
  requireUser.mockRejectedValue(new Error("Not allowed"));
  await expect(call("right")).rejects.toThrow("Not allowed");
  for (const args of requireUser.mock.calls)
    expect(args).toEqual(["token", "admin"]);
  expect(rpc).not.toHaveBeenCalled();
  expect(from).not.toHaveBeenCalled();
});

/** What the database answers after the reset: these files, and these chats. */
function after(files: () => string[], chats: string[] = []) {
  rpc.mockImplementation(async (name) =>
    name === "reset_all" ? { error: null } : { data: files(), error: null },
  );
  from.mockReturnValue({
    select: async () => ({ data: chats.map((id) => ({ id })), error: null }),
  });
}

it("keeps the calling admin, and refuses when the backup is out of date", async () => {
  rpc.mockResolvedValue({ error: { code: "PT409", message: "old" } });
  const backup = { members: 1, chats: 1, messages: 1, files: 0 };
  expect(
    await actions.resetAction("token", "right", { backup, testTeam: true }),
  ).toEqual({ error: expect.stringContaining("Dobara backup lo") });
  expect(rpc.mock.calls).toEqual([
    ["reset_all", { p_keep: ID, p_backup: backup }],
  ]);
  expect(makeTestTeam).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});

it("a reset that did not happen is an error, and touches nothing else", async () => {
  rpc.mockResolvedValue({ error: { code: "", message: "timeout" } });
  await expect(reset("right", true)).rejects.toThrow("Unavailable");
  expect(makeTestTeam).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});

it("once the reset is done, it says what did not work after it", async () => {
  after(() => ["a"]);
  remove.mockResolvedValue({ data: [], error: null });
  makeTestTeam.mockRejectedValue(new Error("down"));
  expect(await reset("right", true)).toEqual({
    data: { team: null, teamFailed: true, filesLeft: true },
  });
  expect((await reset()) as object).toMatchObject({
    data: { teamFailed: false },
  });
  expect(makeTestTeam).toHaveBeenCalledOnce();
});

it("removes all files, a part at a time", async () => {
  let left = Array.from({ length: 450 }, (_, i) => `file ${i}`);
  after(() => left);
  remove.mockImplementation(async (names: string[]) => {
    left = left.filter((f) => !names.includes(f));
    return { data: names, error: null };
  });
  expect(await reset()).toMatchObject({ data: { filesLeft: false } });
  expect(remove).toHaveBeenCalledTimes(3);
});

it("leaves the files of an import alone that began in the meantime", async () => {
  after(() => ["new-chat/a/1", "old-chat/a/2"].slice(0, left), ["new-chat"]);
  let left = 2;
  remove.mockImplementation(async (names: string[]) => {
    left = 1;
    return { data: names, error: null };
  });
  expect(await reset()).toMatchObject({ data: { filesLeft: false } });
  expect(remove.mock.calls).toEqual([[["old-chat/a/2"]]]);
});
