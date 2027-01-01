import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";

const me = randomUUID();
const chatId = randomUUID();
const info = vi.fn();
const remove = vi.fn();
const posted = vi.fn();
const known = vi.fn();

const admin = {
  storage: { from: () => ({ info, remove }) },
  from: (table: string) => ({
    insert: () => ({ select: () => ({ single: posted }) }),
    select: () =>
      table === "messages"
        ? { eq: () => ({ single: known }) }
        : {
            eq: () => ({
              eq: () => ({ maybeSingle: async () => ({ data: { chatId } }) }),
            }),
          },
  }),
};
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("./leftovers", () => ({ removeLeftovers: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  adminClient: () => admin,
  claimsOf: () => ({ sub: me }),
  requireUser: async () => ({ id: me, mustChange: false }),
}));

const send = async () => {
  const { sendFileAction } = await import("./file-actions");
  return sendFileAction("token", {
    chatId,
    path: `${chatId}/${me}/${randomUUID()}`,
    name: "a.pdf",
    text: "",
    replyTo: null,
  });
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  info.mockResolvedValue({ data: { size: 1, contentType: "text/plain" } });
});

it("keeps the file when the answer to the post got lost", async () => {
  posted.mockResolvedValue({ error: { code: "", message: "TimeoutError" } });
  await expect(send()).rejects.toThrow("Unavailable");
  expect(remove).not.toHaveBeenCalled();
});

it("posting the same file again returns the first message", async () => {
  posted.mockResolvedValue({ error: { code: "23505", message: "duplicate" } });
  known.mockResolvedValue({ data: { id: "first" }, error: null });
  expect(await send()).toEqual({ id: "first" });
});

it("asks for a new upload only when the file is clearly gone", async () => {
  info.mockResolvedValue({ error: { message: "Object not found" } });
  expect(await send()).toBeNull();
  info.mockResolvedValue({ error: { message: "fetch failed" } });
  await expect(send()).rejects.toThrow("Unavailable");
  expect(posted).not.toHaveBeenCalled();
});
