/* Throwaway members, chats and files in the real project. Everything made here is
   named "zztest-..." and removed again; real members are never touched. */
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const PREFIX = "zztest-";
const BUCKET = "chat-files";
/** New in every run: the members are real enough to sign in with. */
export const CODE = `Zz-${randomBytes(12).toString("base64url")}`;

const env = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (see .env.example)`);
  return value;
};
export const SUPABASE_URL = env("NEXT_PUBLIC_SUPABASE_URL");
export const PUBLISHABLE_KEY = env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");

export const db = createClient(SUPABASE_URL, env("SUPABASE_SECRET_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const files = db.storage.from(BUCKET);

function ok<T>({ data, error }: { data: T; error: unknown }) {
  if (error) throw error;
  return data as NonNullable<T>;
}

export interface Member {
  id: string;
  uname: string;
  name: string;
}

/** Deletes test members whose Player ID starts with `prefix`, and what they made. */
export async function removeMembers(prefix: string, minutesOld = 0) {
  if (!prefix.startsWith(PREFIX)) throw new Error(`Not a test name: ${prefix}`);
  const before = new Date(Date.now() - minutesOld * 60_000).toISOString();
  const query = db.from("profiles").select("id").like("uname", `${prefix}%`);
  const users = ok(await (minutesOld ? query.lt("created_at", before) : query));
  if (!users.length) return 0;
  const ids = users.map((u) => u.id as string);
  const chats = ok(
    await db
      .from("chats")
      .select("id, chat_members(user_id)")
      .in("created_by", ids),
  );
  for (const chat of chats) {
    const members = chat.chat_members.map((m) => m.user_id as string);
    const real = ok(
      await db
        .from("profiles")
        .select("uname")
        .in("id", members)
        .not("uname", "like", `${PREFIX}%`),
    );
    if (real.length)
      throw new Error(
        `${real[0].uname} is in test chat ${chat.id}; not removed`,
      );
    await Promise.all(
      members.map(async (member) => {
        const folder = `${chat.id}/${member}`;
        const found = ok(await files.list(folder));
        if (found.length)
          ok(await files.remove(found.map((f) => `${folder}/${f.name}`)));
      }),
    );
  }
  if (chats.length)
    ok(
      await db
        .from("chats")
        .delete()
        .in(
          "id",
          chats.map((c) => c.id),
        )
        .select("id"),
    );
  ok(await db.from("profiles").delete().in("id", ids).select("id"));
  return users.length;
}

/** One test's own people and chats. */
export class Team {
  readonly tag = `${PREFIX}${randomBytes(3).toString("hex")}`;

  /** `name` also shows in the app, so it is made unique for this test. */
  async member(
    name: string,
    options: { role?: "admin"; active?: boolean; must_change?: boolean } = {},
  ): Promise<Member> {
    const row = ok(
      await db
        .from("profiles")
        .insert({
          uname: `${this.tag}-${name.toLowerCase()}`,
          name: `${name} ${this.tag.slice(PREFIX.length)}`,
          must_change: false,
          ...options,
        })
        .select("id, uname, name")
        .single(),
    );
    ok(
      await db
        .rpc("set_code", { p_user: row.id, p_code: CODE })
        .then((r) => ({ data: true, error: r.error })),
    );
    return row;
  }

  members = (...names: string[]) =>
    Promise.all(names.map((name) => this.member(name)));

  private async chat(row: object, members: Member[]) {
    const { id } = ok(await db.from("chats").insert(row).select("id").single());
    ok(
      await db
        .from("chat_members")
        .insert(members.map((m) => ({ chat_id: id, user_id: m.id })))
        .select("user_id"),
    );
    return id as string;
  }
  dm = (a: Member, b: Member) =>
    this.chat(
      {
        type: "dm",
        created_by: a.id,
        dm_key: [a.id, b.id].sort().join(":"),
      },
      [a, b],
    );
  group = (name: string, members: Member[]) =>
    this.chat({ type: "group", name, created_by: members[0].id }, members);

  /** Posts texts as `from`, one second apart, the last one just now. */
  async say(chat: string, from: Member, ...texts: string[]) {
    const now = Date.now();
    return ok(
      await db
        .from("messages")
        .insert(
          texts.map((text, i) => ({
            chat_id: chat,
            sender_id: from.id,
            text,
            created_at: new Date(
              now - (texts.length - 1 - i) * 1000,
            ).toISOString(),
          })),
        )
        .select("id"),
    ).map((m) => m.id as string);
  }

  async file(
    chat: string,
    from: Member,
    file: { name: string; type: string; bytes: Buffer },
  ) {
    const path = `${chat}/${from.id}/${randomUUID()}`;
    ok(await files.upload(path, file.bytes, { contentType: file.type }));
    const { id } = ok(
      await db
        .from("messages")
        .insert({
          chat_id: chat,
          sender_id: from.id,
          text: "",
          file_path: path,
          file_name: file.name,
          file_type: file.type,
          file_size: file.bytes.length,
        })
        .select("id")
        .single(),
    );
    return { id: id as string, path };
  }

  remove = () => removeMembers(this.tag);
}

/* ---------- what the database holds ---------- */

export const messagesIn = async (chat: string) =>
  ok(
    await db
      .from("messages")
      .select(
        "id, text, sender_id, file_path, file_name, file_type, deleted_at",
      )
      .eq("chat_id", chat)
      .order("created_at"),
  );

export const storedFiles = async (chat: string, member: Member) =>
  ok(await files.list(`${chat}/${member.id}`)).map((f) => f.name);

export const hasSession = async (member: Member) =>
  ok(await db.from("sessions").select("id").eq("user_id", member.id)).length >
  0;
