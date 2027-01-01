import { beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";

const single = vi.fn();
const insert = vi.fn((_row: object) => ({ select: () => ({ single }) }));
const store = { myId: () => "anna", addMessage: vi.fn(), catchUp: vi.fn() };
vi.mock("@/lib/supabase/client", () => ({
  supabase: () => ({ from: () => ({ insert }) }),
}));
vi.mock("@/features/conversations/services/chat-store", () => ({
  chatStore: store,
}));

const { sendMessage } = await import("./message-service");
const { newId } = await import("@/lib/random");

const lost = { data: null, error: { code: "", message: "Failed to fetch" } };
const message = { id: newId(), chatId: "c", text: "hi" };
const send = async () => {
  const result = sendMessage(message).catch((e) => e);
  await vi.runAllTimersAsync();
  return result;
};

beforeEach(() => {
  vi.resetAllMocks();
  insert.mockImplementation(() => ({ select: () => ({ single }) }));
  vi.useFakeTimers();
});

it("tries an unclear failure once more, as the same message", async () => {
  single.mockResolvedValueOnce(lost).mockResolvedValueOnce({ data: "row" });
  expect(await send()).toBeUndefined();
  expect(insert.mock.calls[1]).toEqual(insert.mock.calls[0]);
  expect(store.addMessage).toHaveBeenCalledWith("row");
});

it("counts as sent when the first try did arrive", async () => {
  const known = { data: null, error: { code: "23505", message: "duplicate" } };
  single.mockResolvedValueOnce(lost).mockResolvedValueOnce(known);
  expect(await send()).toBeUndefined();
  expect(store.catchUp).toHaveBeenCalledOnce();
});

it("gives up after the second try, and at once when refused", async () => {
  single.mockResolvedValue(lost);
  expect(await send()).toEqual(lost.error);
  expect(insert).toHaveBeenCalledTimes(2);
  const refused = { code: "42501", message: "not allowed" };
  single.mockResolvedValue({ data: null, error: refused });
  expect(await send()).toEqual(refused);
  expect(insert).toHaveBeenCalledTimes(3);
});

it("makes ids the server accepts", () => {
  const ids = Array.from({ length: 200 }, newId);
  expect(ids.every((id) => z.uuid().safeParse(id).success)).toBe(true);
  expect(new Set(ids).size).toBe(200);
});
