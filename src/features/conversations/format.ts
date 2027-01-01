import type { Message } from "./types";

export const hm = (ts: number) => new Date(ts).toTimeString().slice(0, 5);

export function formatTime(ts: number, now = Date.now()) {
  const d = new Date(ts);
  const day = d.toDateString();
  if (day === new Date(now).toDateString()) return hm(ts);
  if (day === new Date(now - 864e5).toDateString()) return "Yesterday";
  return `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`;
}

export function dayLabel(ts: number, now = Date.now()) {
  return new Date(ts).toDateString() === new Date(now).toDateString()
    ? "Today"
    : formatTime(ts, now);
}

export type FileKind = "image" | "video" | "audio" | "document";

// only what browsers can show; svg and the rest are plain downloads
const IMAGES = /^image\/(jpeg|png|webp|gif|avif)$/;
const VIDEOS = /^video\/(mp4|webm|quicktime|x-m4v|3gpp)$/;

export function fileKind(type: string): FileKind {
  if (IMAGES.test(type)) return "image";
  if (VIDEOS.test(type)) return "video";
  return type.startsWith("audio/") ? "audio" : "document";
}

export const KIND_ICON: Record<FileKind, string> = {
  image: "📷",
  video: "🎥",
  audio: "🎵",
  document: "📄",
};

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

/** Recordings made in the chat carry this name, so they read as voice messages. */
export const VOICE_NAME = "voice-message";

/** One line for the chat list and for quotes. */
export function previewText({
  text,
  file,
  deleted,
}: Pick<Message, "text" | "file" | "deleted">) {
  if (deleted) return "🚫 Message delete kiya gaya";
  if (!file) return text;
  const kind = fileKind(file.type);
  if (kind === "audio" && file.name.startsWith(VOICE_NAME))
    return "🎤 Voice message";
  const name =
    kind === "image" ? "Photo" : kind === "video" ? "Video" : file.name;
  return `${KIND_ICON[kind]} ${text || name}`;
}

/** `query` is lower case. */
export const matches = (m: Pick<Message, "text" | "file">, query: string) =>
  m.text.toLowerCase().includes(query) ||
  !!m.file?.name.toLowerCase().includes(query);
