import { expect, it, vi } from "vitest";

vi.mock("@/features/conversations/services/chat-store", () => ({
  chatStore: { myId: () => "anna", subscribe: () => {} },
}));
const { restoreDraft, setDraft, takeDraft } = await import("./drafts");

it("only the very same text goes out as the same message", () => {
  restoreDraft("c", "ok", "id-1");
  expect(takeDraft("c")).toBe("id-1");
  // sent: the next "ok" is a message of its own
  setDraft("c", () => "ok");
  expect(takeDraft("c")).toBeUndefined();

  restoreDraft("c", "ok", "id-2");
  setDraft("c", (now) => `${now}!`);
  expect(takeDraft("c")).toBeUndefined();

  setDraft("c", () => "typed since");
  restoreDraft("c", "ok", "id-3");
  expect(takeDraft("c")).toBeUndefined();
});
