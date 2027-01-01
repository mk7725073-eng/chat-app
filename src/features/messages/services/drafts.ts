/* Text typed but not sent yet, one per chat. In memory only, and gone with the lock. */
import { useSyncExternalStore } from "react";
import { chatStore } from "@/features/conversations/services/chat-store";

interface Draft {
  text: string;
  /** of the message this text was already sent as, in case it did arrive */
  sentAs?: string;
}

let drafts: Record<string, Draft> = {};
const listeners = new Set<() => void>();

const textOf = (chatId: string) => drafts[chatId]?.text ?? "";

function put(chatId: string, draft: Draft) {
  if (!chatStore.myId()) return;
  drafts = { ...drafts, [chatId]: draft };
  for (const l of listeners) l();
}

/** A text that was changed is a new message. */
export const setDraft = (chatId: string, next: (now: string) => string) =>
  put(chatId, { text: next(textOf(chatId)) });

/** Empties the box for sending; returns the id to send it with again, if any. */
export function takeDraft(chatId: string) {
  const { sentAs } = drafts[chatId] ?? {};
  put(chatId, { text: "" });
  return sentAs;
}

/** Puts a text that could not be sent back, before anything typed since. */
export function restoreDraft(chatId: string, text: string, sentAs: string) {
  const now = textOf(chatId);
  put(chatId, now.trim() ? { text: `${text}\n${now}` } : { text, sentAs });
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
