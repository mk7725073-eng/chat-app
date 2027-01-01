/* Text typed but not sent yet, one per chat. In memory only, and gone with the lock. */
import { useSyncExternalStore } from "react";
import { chatStore } from "@/features/conversations/services/chat-store";

let drafts: Record<string, string> = {};
const listeners = new Set<() => void>();

const textOf = (chatId: string) => drafts[chatId] ?? "";

export function setDraft(chatId: string, next: (now: string) => string) {
  if (!chatStore.myId()) return;
  drafts = { ...drafts, [chatId]: next(textOf(chatId)) };
  for (const l of listeners) l();
}

chatStore.subscribe(() => {
  if (!chatStore.myId()) drafts = {};
});

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const useDraft = (chatId: string) =>
  useSyncExternalStore(subscribe, () => textOf(chatId));
