"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/admin";
import { sendFileSchema } from "../schemas/attachment";

const BUCKET = "chat-files";
/** How long a link to a file works, for whoever holds it. */
const URL_SECONDS = 600;

/** The caller, if they may use this chat; throws otherwise. */
async function requireMember(token: string, chatId: string) {
  const { admin, id, mustChange } = await requireUser(token);
  const { data } = await admin
    .from("chat_members")
    .select("chat_id")
    .eq("chat_id", z.uuid().parse(chatId))
    .eq("user_id", id)
    .maybeSingle();
  if (!data || mustChange) throw new Error("Not allowed");
  return { admin, id };
}

/** Where the browser can upload one new file for this chat. */
export async function createUploadAction(token: string, chatId: string) {
  const { admin, id } = await requireMember(token, chatId);
  const { data, error } = await admin.storage
    .from(BUCKET)
    .createSignedUploadUrl(`${chatId}/${id}/${randomUUID()}`);
  if (error) throw new Error("Unavailable");
  return { path: data.path, url: data.signedUrl };
}

/** Posts an uploaded file as a message. Size and type come from storage, not the caller. */
export async function sendFileAction(
  token: string,
  input: z.input<typeof sendFileSchema>,
) {
  const { chatId, path, name, text, replyTo } = sendFileSchema.parse(input);
  const { admin, id } = await requireMember(token, chatId);
  const own = `${chatId}/${id}/`;
  if (
    !path.startsWith(own) ||
    !z.uuid().safeParse(path.slice(own.length)).success
  )
    throw new Error("Not allowed");
  const files = admin.storage.from(BUCKET);
  const stored = await files.info(path);
  if (stored.error) throw new Error("Unavailable");
  const { error } = await admin.from("messages").insert({
    chat_id: chatId,
    sender_id: id,
    text,
    reply_to: replyTo,
    file_path: path,
    file_name: name,
    file_type: (stored.data.contentType || "application/octet-stream")
      .toLowerCase()
      .slice(0, 150),
    file_size: stored.data.size,
  });
  if (!error) return;
  console.error("send file failed:", error.message);
  // 23505: this path is already a message, whose file must stay
  if (error.code !== "23505") await files.remove([path]);
  throw new Error("Unavailable");
}

/** Short-lived links for the messages the caller may see: message id -> URL. */
export async function fileUrlsAction(token: string, messageIds: string[]) {
  const { admin, id, mustChange } = await requireUser(token);
  if (mustChange) throw new Error("Not allowed");
  const ids = z.array(z.uuid()).max(200).parse(messageIds);
  // the inner join keeps only chats the caller belongs to
  const { data, error } = await admin
    .from("messages")
    .select("id, file_path, chats!inner(chat_members!inner(user_id))")
    .in("id", ids)
    .eq("chats.chat_members.user_id", id)
    .not("file_path", "is", null);
  if (error) throw new Error("Unavailable");
  if (!data.length) return {};
  const signed = await admin.storage.from(BUCKET).createSignedUrls(
    data.map((m) => m.file_path as string),
    URL_SECONDS,
  );
  if (signed.error) throw new Error("Unavailable");
  const byPath = new Map(signed.data.map((s) => [s.path, s.signedUrl]));
  return Object.fromEntries(
    data.flatMap((m): [string, string][] => {
      const url = byPath.get(m.file_path);
      return url ? [[m.id as string, url]] : [];
    }),
  );
}

/** Deletes the caller's own message for everyone, with its file. */
export async function deleteMessageAction(token: string, messageId: string) {
  const { admin, id, mustChange } = await requireUser(token);
  if (mustChange) throw new Error("Not allowed");
  const found = await admin
    .from("messages")
    .select("file_path")
    .eq("id", z.uuid().parse(messageId))
    .eq("sender_id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (found.error) throw new Error("Unavailable");
  if (!found.data) return;
  // the file first: if this fails, the message still knows its path for a retry
  if (found.data.file_path) {
    const removed = await admin.storage
      .from(BUCKET)
      .remove([found.data.file_path]);
    if (removed.error) throw new Error("Unavailable");
  }
  const { error } = await admin
    .from("messages")
    .update({
      deleted_at: new Date().toISOString(),
      text: "",
      file_path: null,
      file_name: null,
      file_type: null,
      file_size: null,
    })
    .eq("id", messageId)
    .eq("sender_id", id);
  if (error) throw new Error("Unavailable");
}
