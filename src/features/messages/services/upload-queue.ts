/* Files on their way. Kept outside the chat window, so an upload goes on while
   another chat is open. Locking the chat drops everything. */
import { useSyncExternalStore } from "react";
import { chatStore } from "@/features/conversations/services/chat-store";
import { sfx } from "@/features/profile/sound";
import { postFile, type Stored, UploadError, uploadFile } from "./file-service";

export interface Upload {
  key: string;
  chatId: string;
  file: File;
  text: string;
  replyTo: string | null;
  shrink: boolean;
  /** set once the file itself has arrived, so another try only posts it */
  stored: Stored | null;
  /** 0 to 1 */
  progress: number;
  error: string | null;
}

let uploads: Upload[] = [];
let sending: { key: string; stop: AbortController } | null = null;
let nextKey = 0;
const listeners = new Set<() => void>();

function set(next: Upload[]) {
  uploads = next;
  for (const l of listeners) l();
}
const patch = (key: string, change: Partial<Upload>) =>
  set(uploads.map((u) => (u.key === key ? { ...u, ...change } : u)));

const drop = (key: string) => set(uploads.filter((u) => u.key !== key));

/** One at a time, so files arrive in the order they were picked. */
async function run() {
  if (sending) return;
  const next = uploads.find((u) => !u.error);
  if (!next) return;
  const mine = { key: next.key, stop: new AbortController() };
  sending = mine;
  try {
    const { signal } = mine.stop;
    let { stored } = next;
    if (!stored) {
      stored = await uploadFile(next, signal, (progress) =>
        patch(next.key, { progress }),
      );
      patch(next.key, { stored });
    }
    signal.throwIfAborted();
    if (!(await postFile(next, stored))) {
      patch(next.key, { stored: null });
      throw new Error("Gone");
    }
    if (!signal.aborted) sfx("tap");
    drop(next.key);
  } catch (e) {
    if (!mine.stop.signal.aborted)
      patch(next.key, {
        error: e instanceof UploadError ? e.message : "Nahi gaya",
      });
  }
  if (sending === mine) sending = null;
  run();
}

export function cancelUpload(key: string) {
  if (sending?.key === key) sending.stop.abort();
  drop(key);
}

export function retryUpload(key: string) {
  set(
    uploads.map((u) =>
      u.key === key ? { ...u, error: null, progress: u.stored ? 1 : 0 } : u,
    ),
  );
  run();
}

export function queueUploads(
  items: Pick<Upload, "chatId" | "file" | "text" | "replyTo" | "shrink">[],
) {
  set([
    ...uploads,
    ...items.map((item) => ({
      ...item,
      key: String(nextKey++),
      stored: null,
      progress: 0,
      error: null,
    })),
  ]);
  run();
}

chatStore.subscribe(() => {
  if (chatStore.myId() || !uploads.length) return;
  sending?.stop.abort();
  sending = null;
  set([]);
});

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const NONE: Upload[] = [];

export function useUploads(chatId: string) {
  const all = useSyncExternalStore(
    subscribe,
    () => uploads,
    () => NONE,
  );
  return all.filter((u) => u.chatId === chatId);
}
