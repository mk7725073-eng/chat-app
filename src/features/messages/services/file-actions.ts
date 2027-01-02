"use server";

import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { adminClient, claimsOf, requireUser } from "@/lib/supabase/admin";
import { FILES_BUCKET, sendFileSchema } from "../schemas/attachment";
import { removeLeftovers } from "./leftovers";

/* In these actions the first queries start together with the permission check, to
   save round trips. Nothing is written or returned before the check has passed. */

/** How long a link to a file works, for whoever holds it. */
const URL_SECONDS = 600;

/** The caller, if they are past their first sign-in; throws otherwise. */
async function requireReady(token: string) {
  const { id, mustChange } = await requireUser(token);
  if (mustChange) throw new Error("Not allowed");
  return id;
}

/** The caller, if they may use this chat; throws otherwise. */
async function requireMember(token: string, chatId: string) {
  const [id, member] = await Promise.all([
    requireReady(token),
    adminClient()
      .from("chat_members")
      .select("chat_id")
      .eq("chat_id", chatId)
      .eq("user_id", claimsOf(token).sub)
      .maybeSingle(),
  ]);
  if (!member.data) throw new Error("Not allowed");
  return id;
}

/** Where the browser can upload one new file for this chat. */
export async function createUploadAction(token: string, chatId: string) {
  const folder = `${z.uuid().parse(chatId)}/${claimsOf(token).sub}`;
  const files = adminClient().storage.from(FILES_BUCKET);
  const [{ data, error }] = await Promise.all([
    files.createSignedUploadUrl(`${folder}/${randomUUID()}`),
    requireMember(token, chatId),
  ]);
  if (error) throw new Error("Unavailable");
  after(() =>
    removeLeftovers(adminClient(), FILES_BUCKET, folder).catch((e) =>
      console.error("clean-up failed:", e),
    ),
  );
  return { path: data.path, url: data.signedUrl };
}

/**
 * Posts an uploaded file as a message and returns its row. Size and type come from
 * storage, not the caller. Posting the same file again returns the first message;
 * null means the file is no longer there and has to be uploaded again.
 */
export async function sendFileAction(
  token: string,
  input: z.input<typeof sendFileSchema>,
) {
  const { chatId, path, name, text, replyTo } = sendFileSchema.parse(input);
  const own = `${chatId}/${claimsOf(token).sub}/`;
  if (
    !path.startsWith(own) ||
    !z.uuid().safeParse(path.slice(own.length)).success
  )
    throw new Error("Not allowed");
  const admin = adminClient();
  const [stored, id] = await Promise.all([
    admin.storage.from(FILES_BUCKET).info(path),
    requireMember(token, chatId),
  ]);
  if (stored.error) {
    // only a clear "not found" means it has to be uploaded again
    if (/not.?found/i.test(stored.error.message)) return null;
    throw new Error("Unavailable");
  }
  const posted = await admin
    .from("messages")
    .insert({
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
    })
    .select()
    .single();
  if (!posted.error) return posted.data;
  // 23505: this file is already a message, and the answer got lost on its way
  if (posted.error.code === "23505") {
    const known = await admin
      .from("messages")
      .select()
      .eq("file_path", path)
      .single();
    if (!known.error) return known.data;
    throw new Error("Unavailable");
  }
  // the message may exist even so, if only the answer got lost: keep its file
  console.error("send file failed:", posted.error.message);
  throw new Error("Unavailable");
}

/** Short-lived links for the messages the caller may see: message id -> URL. */
export async function fileUrlsAction(token: string, messageIds: string[]) {
  const ids = z.array(z.uuid()).max(200).parse(messageIds);
  const admin = adminClient();
  const [{ data, error }] = await Promise.all([
    // the inner join keeps only chats the caller belongs to
    admin
      .from("messages")
      .select("id, file_path, chats!inner(chat_members!inner(user_id))")
      .in("id", ids)
      .eq("chats.chat_members.user_id", claimsOf(token).sub)
      .not("file_path", "is", null),
    requireReady(token),
  ]);
  if (error) throw new Error("Unavailable");
  if (!data.length) return {};
  const signed = await admin.storage.from(FILES_BUCKET).createSignedUrls(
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

/** Deletes the caller's own message for everyone, with its file; returns what is left of it. */
export async function deleteMessageAction(token: string, messageId: string) {
  const admin = adminClient();
  const message = z.uuid().parse(messageId);
  const [found, id] = await Promise.all([
    admin
      .from("messages")
      .select("file_path")
      .eq("id", message)
      .eq("sender_id", claimsOf(token).sub)
      .maybeSingle(),
    requireReady(token),
  ]);
  if (found.error) throw new Error("Unavailable");
  if (!found.data) throw new Error("Not allowed");
  // the file first: if this fails, the message still knows its path for a retry
  if (found.data.file_path) {
    const removed = await admin.storage
      .from(FILES_BUCKET)
      .remove([found.data.file_path]);
    if (removed.error) throw new Error("Unavailable");
  }
  const { data, error } = await admin
    .from("messages")
    .update({
      deleted_at: new Date().toISOString(),
      text: "",
      file_path: null,
      file_name: null,
      file_type: null,
      file_size: null,
    })
    .eq("id", message)
    .eq("sender_id", id)
    .select()
    .single();
  if (error) throw new Error("Unavailable");
  return data;
}
