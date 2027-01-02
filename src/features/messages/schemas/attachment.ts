import { z } from "zod";

/** The private storage bucket. */
export const FILES_BUCKET = "chat-files";

/** The Supabase plan's own limit per file (free: 50 MB). Raise it with the plan. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

const RESERVED = /[\p{Cc}\p{Cf}/\\]/gu;

/** Drops what could disguise the name: control and direction marks, slashes. */
export const fileName = z.string().transform((name) => {
  const clean = name.replace(RESERVED, "").trim() || "file";
  if (clean.length <= 200) return clean;
  // keep the extension, or the download would not open
  const ext = /\.[^.]{1,12}$/.exec(clean)?.[0] ?? "";
  return clean.slice(0, 200 - ext.length) + ext;
});

export const sendFileSchema = z.object({
  chatId: z.uuid(),
  path: z.string().max(200),
  name: fileName,
  text: z.string().trim().max(4000),
  replyTo: z.uuid().nullable(),
});

/** Why this file cannot be sent, or null. The reason first: a long name may be cut off. */
export function fileProblem(file: { name: string; size: number }) {
  if (!file.size) return `Khaali file: ${file.name}`;
  if (file.size > MAX_FILE_BYTES)
    return `File bahut badi hai (max ${MAX_FILE_BYTES / 1024 ** 2} MB): ${file.name}`;
  return null;
}
