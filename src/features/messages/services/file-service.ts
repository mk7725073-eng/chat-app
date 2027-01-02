/* Uploads, file links and deletion for the open chats. */
import { useEffect, useRef, useState } from "react";
import { fileKind } from "@/features/conversations/format";
import { chatStore } from "@/features/conversations/services/chat-store";
import { session } from "@/lib/supabase/client";
import {
  createUploadAction,
  deleteMessageAction,
  fileUrlsAction,
  sendFileAction,
} from "./file-actions";

const token = () => {
  const now = session();
  if (!now) throw new Error("Not signed in");
  return now.token;
};

/* ---------- sending ---------- */

/** A reason worth showing as it is; other errors get a general message. */
export class UploadError extends Error {}

const PHOTO_SIDE = 1600;

/**
 * A smaller JPEG for photos. Redrawing also drops what the camera wrote into the
 * file, such as the place. GIFs and formats the browser cannot read stay as they are.
 */
async function shrinkPhoto(file: File): Promise<File> {
  if (fileKind(file.type) !== "image" || file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.fillStyle = "#fff"; // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/jpeg", 0.82),
  );
  if (!blob) return file;
  const name = `${file.name.replace(/\.[^.]*$/, "") || "photo"}.jpg`;
  return new File([blob], name, { type: "image/jpeg" });
}

/** XHR, because fetch cannot report upload progress. */
function put(
  url: string,
  file: File,
  signal: AbortSignal,
  onProgress: (done: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const stop = () => xhr.abort();
    signal.addEventListener("abort", stop);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () =>
      xhr.status < 300
        ? resolve()
        : reject(
            new UploadError(
              /413|exceeded/.test(`${xhr.status} ${xhr.responseText}`)
                ? "File bahut badi hai"
                : "Upload nahi hua",
            ),
          );
    xhr.onerror = () => reject(new UploadError("Internet check karo"));
    xhr.onabort = () => reject(new Error("Aborted"));
    xhr.onloadend = () => signal.removeEventListener("abort", stop);
    const form = new FormData();
    // no longer than the link itself works
    form.append("cacheControl", "600");
    form.append("", file);
    xhr.open("PUT", url);
    xhr.send(form);
  });
}

/** A file that is in storage but not yet a message. */
export interface Stored {
  path: string;
  name: string;
}

export async function uploadFile(
  item: { chatId: string; file: File; shrink: boolean },
  signal: AbortSignal,
  onProgress: (done: number) => void,
): Promise<Stored> {
  const file = item.shrink ? await shrinkPhoto(item.file) : item.file;
  const { path, url } = await createUploadAction(token(), item.chatId);
  signal.throwIfAborted();
  await put(url, file, signal, onProgress);
  return { path, name: file.name };
}

/** Posts a stored file as a message. False when it is gone and has to be uploaded again. */
export async function postFile(
  item: { chatId: string; text: string; replyTo: string | null },
  stored: Stored,
) {
  const row = await sendFileAction(token(), {
    chatId: item.chatId,
    text: item.text,
    replyTo: item.replyTo,
    ...stored,
  });
  if (row) chatStore.addMessage(row);
  return !!row;
}

/* ---------- links ---------- */

// a little less than the server's 10 minutes
const FRESH_MS = 9 * 60_000;
let links = new Map<string, { url: Promise<string>; until: number }>();
let batch: { ids: string[]; urls: Promise<Record<string, string>> } | null =
  null;

chatStore.subscribe(() => {
  if (!chatStore.myId() && links.size) links = new Map();
});

/** One request for everything asked in the same moment, as when a chat opens. */
function request(id: string) {
  if (!batch || batch.ids.length >= 200) {
    const ids: string[] = [];
    batch = {
      ids,
      urls: new Promise((resolve) => setTimeout(resolve, 20)).then(() => {
        if (batch?.ids === ids) batch = null;
        return fileUrlsAction(token(), ids);
      }),
    };
  }
  batch.ids.push(id);
  return batch.urls.then((urls) => {
    if (!urls[id]) throw new Error("Gone");
    return urls[id];
  });
}

/** A link that works for at least a minute. `renew` skips the remembered one. */
export function fileUrl(messageId: string, renew = false) {
  const known = links.get(messageId);
  if (known && !renew && known.until > Date.now()) return known.url;
  const url = request(messageId);
  const mine = links;
  mine.set(messageId, { url, until: Date.now() + FRESH_MS });
  url.catch(() => mine.delete(messageId));
  return url;
}

/** The link for a file on screen, renewed whenever it has run out. */
export function useFileUrl(messageId: string) {
  const [link, setLink] = useState<{ url: string; attempt: number }>();
  const [failed, setFailed] = useState(false);
  const [renewals, setRenewals] = useState(0);
  const justRenewed = useRef(false);
  useEffect(() => {
    let gone = false;
    fileUrl(messageId, renewals > 0).then(
      (url) => !gone && setLink({ url, attempt: renewals }),
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [messageId, renewals]);
  const renew = () => {
    justRenewed.current = true;
    setFailed(false);
    setRenewals((n) => n + 1);
  };
  return {
    url: link?.url,
    /** For `key`: a new link can be the same text, and still has to be tried. */
    attempt: link?.attempt,
    failed,
    /** Asks for a new link; gives up when the new one does not work either. */
    onError: () => (justRenewed.current ? setFailed(true) : renew()),
    /** The link works, so the next error means that it has run out. */
    onLoad: () => {
      justRenewed.current = false;
    },
    retry: renew,
  };
}

export function saveAs(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Fetched here instead of opening the link: an error cannot take the page away,
 * and a lock in the meantime means nothing is saved over the game.
 */
export async function downloadFile(messageId: string, name: string) {
  const mine = session()?.sessionId;
  const res = await fetch(await fileUrl(messageId), { cache: "no-store" });
  if (!res.ok) throw new Error("Gone");
  const bytes = await res.arrayBuffer();
  if (!mine || session()?.sessionId !== mine) return;
  // a neutral type, so no browser opens the file as a page of this site
  saveAs(new Blob([bytes], { type: "application/octet-stream" }), name);
}

/* ---------- deleting ---------- */

export async function deleteMessage(messageId: string) {
  const row = await deleteMessageAction(token(), messageId);
  links.delete(messageId);
  chatStore.addMessage(row);
}
