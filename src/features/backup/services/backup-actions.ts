"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { checkCode } from "@/features/auth/services/check-code";
import { FILES_BUCKET } from "@/features/messages/schemas/attachment";
import { requireUser } from "@/lib/supabase/admin";
import {
  type ChatMemberRow,
  type ChatRow,
  type Counts,
  filePath,
  importFilesSchema,
  importSchema,
  MAX_LINKS,
  type MemberRow,
  type MessageRow,
  PAGE,
  type People,
  resetSchema,
} from "../schemas/backup";
import { makeTestTeam, type TestTeam } from "./test-team";

/* These can read or delete everything, so a signed-in admin is not enough: each
   call also needs the admin's own code, checked and counted like a sign-in. */

export type Reply<T> = { error: string } | { data: T };

const WRONG_CODE = {
  error: "Aapka code galat hai. 5 baar galat hone par thodi der rukna padega.",
};
/** How long a link to a file works. */
const URL_SECONDS = 600;

function fail(what: string, error: { message: string }): never {
  console.error(`${what} failed:`, error.message);
  throw new Error("Unavailable");
}

/** The calling admin; null when their code is wrong. Throws for anyone else. */
async function owner(token: string, code: string) {
  const sent = z.string().min(1).max(72).parse(code);
  const me = await requireUser(token, "admin");
  if (me.mustChange) throw new Error("Not allowed");
  return (await checkCode(me.uname, sent)) === me.id ? me : null;
}

/** Every row, although one request brings only so many. */
async function allRows<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: unknown[] | null;
    error: { message: string } | null;
  }>,
) {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + 999);
    if (error) fail("read", error);
    if (!data?.length) return rows;
    rows.push(...(data as T[]));
  }
}

/** How much there is. Only numbers, so without the code. */
export async function countsAction(token: string): Promise<Reply<Counts>> {
  const { admin } = await requireUser(token, "admin");
  const { data, error } = await admin.rpc("data_counts");
  if (error) fail("data_counts", error);
  return { data };
}

/* ---------- backup ---------- */

/* Read the messages first: whoever and whatever they belong to is then sure to be
   in the lists read after them. */

export async function readMessagesAction(
  token: string,
  code: string,
  from: number,
): Promise<Reply<MessageRow[]>> {
  const start = z.number().int().nonnegative().parse(from);
  const me = await owner(token, code);
  if (!me) return WRONG_CODE;
  const { data, error } = await me.admin
    .from("messages")
    .select(
      "id, chat_id, sender_id, text, reply_to, created_at, deleted_at, file_path, file_name, file_type, file_size",
    )
    .order("created_at")
    .order("id")
    .range(start, start + PAGE - 1);
  if (error) fail("read messages", error);
  return { data };
}

export async function readPeopleAction(
  token: string,
  code: string,
): Promise<Reply<People>> {
  const me = await owner(token, code);
  if (!me) return WRONG_CODE;
  const chats = await allRows<ChatRow>((from, to) =>
    me.admin
      .from("chats")
      .select("id, type, name, dm_key, created_by, created_at")
      .order("created_at")
      .order("id")
      .range(from, to),
  );
  const chatMembers = await allRows<ChatMemberRow>((from, to) =>
    me.admin
      .from("chat_members")
      .select("chat_id, user_id, last_read_at")
      .order("chat_id")
      .order("user_id")
      .range(from, to),
  );
  const members = await allRows<MemberRow>((from, to) =>
    me.admin
      .from("profiles")
      .select("id, uname, name, role, created_at")
      .order("created_at")
      .order("id")
      .range(from, to),
  );
  // without the chats that were started just now
  const known = new Set(chats.map((c) => c.id));
  return {
    data: {
      members,
      chats,
      chatMembers: chatMembers.filter((m) => known.has(m.chat_id)),
    },
  };
}

const paths = z.array(filePath).min(1).max(MAX_LINKS);

/** A download link for each file; null for one that is no longer there. */
export async function readFilesAction(
  token: string,
  code: string,
  wanted: string[],
): Promise<Reply<(string | null)[]>> {
  const list = paths.parse(wanted);
  const me = await owner(token, code);
  if (!me) return WRONG_CODE;
  const { data, error } = await me.admin.storage
    .from(FILES_BUCKET)
    .createSignedUrls(list, URL_SECONDS);
  if (error) fail("file links", error);
  const urls = new Map(data.map((d) => [d.path, d.error ? null : d.signedUrl]));
  return { data: list.map((path) => urls.get(path) ?? null) };
}

/* ---------- reset ---------- */

export interface ResetResult {
  /** null: not asked for, or it did not work */
  team: TestTeam | null;
  teamFailed: boolean;
  /** some files are still stored; the next reset removes them */
  filesLeft: boolean;
}

/** Removes the files of all the chats that are gone; false when some are left. */
async function removeUnusedFiles(admin: SupabaseClient) {
  for (;;) {
    const unused = await admin.rpc("unused_files");
    if (unused.error) return false;
    // a chat that is there now came after the reset: an import puts its chats in
    // first, then their files, and only then the messages that point at them
    const chats = await admin.from("chats").select("id");
    if (chats.error) return false;
    const now = new Set(chats.data.map((c) => c.id));
    const old = (unused.data as string[]).filter(
      (path) => !now.has(path.split("/")[0]),
    );
    if (!old.length) return true;
    const removed = await admin.storage
      .from(FILES_BUCKET)
      // not all at once: one request has to finish within its time limit
      .remove(old.slice(0, 200));
    if (removed.error || !removed.data.length) return false;
  }
}

/** Deletes every chat, file and member except the calling admin. */
export async function resetAction(
  token: string,
  code: string,
  options: z.input<typeof resetSchema>,
): Promise<Reply<ResetResult>> {
  const { backup, testTeam } = resetSchema.parse(options);
  const me = await owner(token, code);
  if (!me) return WRONG_CODE;
  const { error } = await me.admin.rpc("reset_all", {
    p_keep: me.id,
    p_backup: backup,
  });
  if (error?.code === "PT409")
    return {
      error:
        "Backup ke baad kuch naya aaya hai, isliye reset nahi kiya. Dobara backup lo.",
    };
  if (error) fail("reset_all", error);

  // from here on the reset is done, whatever happens to the rest
  let team: TestTeam | null = null;
  if (testTeam)
    team = await makeTestTeam(me.admin, me.id).catch((e) => {
      console.error("test team failed:", e);
      return null;
    });
  const clean = await removeUnusedFiles(me.admin).catch(() => false);
  return {
    data: { team, teamFailed: testTeam && !team, filesLeft: !clean },
  };
}

/* ---------- import ---------- */

const KEYS = {
  profiles: "id",
  chats: "id",
  chat_members: "chat_id,user_id",
  messages: "id",
};

/** Adds rows of a backup. Rows that are already there stay as they are. */
export async function importRowsAction(
  token: string,
  code: string,
  part: z.input<typeof importSchema>,
): Promise<Reply<true>> {
  const { table, rows } = importSchema.parse(part);
  const me = await owner(token, code);
  if (!me) return WRONG_CODE;
  const added: object[] =
    table === "profiles"
      ? // a backup holds no codes: the admin gives each of them a new one
        rows.map((m) => ({ ...m, active: false, must_change: true }))
      : rows;
  const { error } = await me.admin
    .from(table)
    .upsert(added, { onConflict: KEYS[table], ignoreDuplicates: true });
  if (error) fail(`import ${table}`, error);
  return { data: true };
}

/**
 * An upload link for each message's file; null when nothing is missing: the file or
 * the message is already there, and a deleted message must not get its file back.
 */
export async function importFilesAction(
  token: string,
  code: string,
  wanted: z.input<typeof importFilesSchema>,
): Promise<Reply<(string | null)[]>> {
  const list = importFilesSchema.parse(wanted);
  const me = await owner(token, code);
  if (!me) return WRONG_CODE;
  const posted = await me.admin
    .from("messages")
    .select("id")
    .in(
      "id",
      list.map((m) => m.id),
    );
  if (posted.error) fail("read messages", posted.error);
  const known = new Set(posted.data.map((m) => m.id));
  const files = me.admin.storage.from(FILES_BUCKET);
  const links = await Promise.all(
    list.map(async ({ id, path }) => {
      if (known.has(id)) return null;
      const { data, error } = await files.createSignedUploadUrl(path);
      if (!error) return data.signedUrl;
      if (/already exists|duplicate/i.test(error.message)) return null;
      return fail("upload link", error);
    }),
  );
  return { data: links };
}
