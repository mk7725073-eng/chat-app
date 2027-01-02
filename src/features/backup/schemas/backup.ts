import { z } from "zod";

/* ---------- forms ---------- */

const myCode = z.string().min(1, "Apna code daalo").max(72);

export const codeForm = z.object({
  password: z.string(),
  confirm: z.string(),
  code: myCode,
});
export const backupForm = codeForm
  .extend({
    // whoever gets hold of the file can try passwords as long as they like
    password: z.string().min(10, "Kam se kam 10 characters").max(200),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "Dono password match nahi hue",
  })
  .refine((v) => v.password !== v.code, {
    path: ["password"],
    message: "Login code se alag password rakho",
  });
export const importForm = z.object({
  file: z.instanceof(File, { error: "Backup file chuno" }),
  password: z.string().min(1, "Backup ka password daalo").max(200),
  code: myCode,
});

/* ---------- what a backup holds ---------- */

/** How many messages one request reads; they must fit in one answer of the host. */
export const PAGE = 250;
/** How many rows one request of an import may bring. */
export const MAX_ROWS = 500;
/** How many file links one request asks for. */
export const MAX_LINKS = 50;

const id = z.guid().toLowerCase();
const time = z.iso.datetime({ offset: true });

const member = z.object({
  id,
  uname: z.string().regex(/^[a-z0-9._-]{3,24}$/),
  name: z.string().min(1).max(80),
  role: z.enum(["admin", "member"]),
  created_at: time,
});
const chat = z
  .object({
    id,
    type: z.enum(["dm", "group"]),
    name: z.string().max(80).nullable(),
    dm_key: z.string().nullable(),
    created_by: id,
    created_at: time,
  })
  .refine((c) => (c.type === "dm") === !!c.dm_key);
const chatMember = z.object({ chat_id: id, user_id: id, last_read_at: time });

/** `<chat id>/<sender id>/<random id>`: where an import may write, and nowhere else. */
export const filePath = z
  .string()
  .refine(
    (path) =>
      path.split("/").length === 3 &&
      path.split("/").every((part) => id.safeParse(part).success),
  );
const message = z
  .object({
    id,
    chat_id: id,
    sender_id: id.nullable(),
    text: z.string().max(8000), // the database counts an emoji as one, not two
    reply_to: id.nullable(),
    created_at: time,
    deleted_at: time.nullable(),
    file_path: filePath.nullable(),
    file_name: z.string().min(1).max(400).nullable(),
    file_type: z.string().min(1).max(150).nullable(),
    file_size: z.number().int().positive().nullable(),
  })
  .refine(
    (m) =>
      !m.file_path || m.file_path.startsWith(`${m.chat_id}/${m.sender_id}/`),
  );

export type MemberRow = z.infer<typeof member>;
export type ChatRow = z.infer<typeof chat>;
export type ChatMemberRow = z.infer<typeof chatMember>;
export type MessageRow = z.infer<typeof message>;
export interface People {
  members: MemberRow[];
  chats: ChatRow[];
  chatMembers: ChatMemberRow[];
}

const ids = (rows: { id: string }[]) => new Set(rows.map((r) => r.id));

/** Everything but the files. Each row may only point at rows that are in it too. */
export const contentSchema = z
  .object({
    version: z.literal(1),
    createdAt: time,
    members: z.array(member),
    chats: z.array(chat),
    chatMembers: z.array(chatMember),
    messages: z.array(message),
  })
  .refine((b) => {
    const members = ids(b.members);
    const chats = ids(b.chats);
    const messages = ids(b.messages);
    const pairs = new Map(b.chats.map((c) => [c.id, c.dm_key?.split(":")]));
    return (
      members.size === b.members.length &&
      chats.size === b.chats.length &&
      messages.size === b.messages.length &&
      b.chats.every(
        (c) =>
          members.has(c.created_by) &&
          (!c.dm_key || c.dm_key.split(":").every((m) => members.has(m))),
      ) &&
      b.chatMembers.every(
        (m) =>
          chats.has(m.chat_id) &&
          members.has(m.user_id) &&
          // nobody else gets into a personal chat, whoever made the file
          (pairs.get(m.chat_id)?.includes(m.user_id) ?? true),
      ) &&
      b.messages.every(
        (m) =>
          chats.has(m.chat_id) &&
          (!m.sender_id || members.has(m.sender_id)) &&
          (!m.reply_to || messages.has(m.reply_to)),
      )
    );
  }, "Rows do not fit together");
export type Content = z.infer<typeof contentSchema>;

const count = z.number().int().nonnegative();
export const countsSchema = z.object({
  members: count,
  chats: count,
  messages: count,
  files: count,
});
/** The same numbers as data_counts() in the database. */
export type Counts = z.infer<typeof countsSchema>;

export const countsOf = (b: Content): Counts => ({
  members: b.members.length,
  chats: b.chats.length,
  messages: b.messages.length,
  files: b.messages.filter((m) => m.file_path).length,
});

/* ---------- requests ---------- */

export const resetSchema = z.object({
  /** What is in the backup just made; null: reset without one. */
  backup: countsSchema.nullable(),
  testTeam: z.boolean(),
});

export const importFilesSchema = z
  .array(z.object({ id, path: filePath }))
  .min(1)
  .max(MAX_LINKS);

const rows = <T extends z.ZodType>(row: T) => z.array(row).max(MAX_ROWS);
export const importSchema = z.discriminatedUnion("table", [
  z.object({ table: z.literal("profiles"), rows: rows(member) }),
  z.object({ table: z.literal("chats"), rows: rows(chat) }),
  z.object({ table: z.literal("chat_members"), rows: rows(chatMember) }),
  z.object({ table: z.literal("messages"), rows: rows(message) }),
]);
export type ImportPart = z.infer<typeof importSchema>;
