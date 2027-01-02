/* Runs a backup, a reset or an import from the browser, step by step. */
import { chatStore } from "@/features/conversations/services/chat-store";
import { saveAs } from "@/features/messages/services/file-service";
import { session } from "@/lib/supabase/client";
import {
  type Content,
  type Counts,
  contentSchema,
  countsOf,
  type ImportPart,
  MAX_LINKS,
  MAX_ROWS,
  type MessageRow,
  PAGE,
} from "../schemas/backup";
import {
  countsAction,
  importFilesAction,
  importRowsAction,
  type Reply,
  readFilesAction,
  readMessagesAction,
  readPeopleAction,
  resetAction,
} from "./backup-actions";
import {
  BackupError,
  type BackupFile,
  createBackupFile,
  openBackupFile,
} from "./backup-file";
import { remap } from "./remap";

export interface Progress {
  label: string;
  done: number;
  total: number;
}
type Report = (progress: Progress) => void;

const TRIES = 3;
/** Next.js takes at most 1 MB per request. */
const MAX_REQUEST_BYTES = 500_000;

/** Again after a lost request, so that one of them does not end a long run. */
async function again<T>(signal: AbortSignal, run: () => Promise<T>) {
  for (let n = 1; ; n++) {
    signal.throwIfAborted();
    try {
      return await run();
    } catch (e) {
      // an answer worth showing will not change
      if (n === TRIES || signal.aborted || e instanceof BackupError) throw e;
      await new Promise((resolve) => setTimeout(resolve, n * 1000));
    }
  }
}

/** Calls a server action that is safe to repeat. */
const ask = <T>(
  signal: AbortSignal,
  call: (token: string) => Promise<Reply<T>>,
) =>
  again(signal, async () => {
    const now = session();
    if (!now) throw new Error("Not signed in");
    return call(now.token);
  }).then((reply) => {
    signal.throwIfAborted();
    if ("error" in reply) throw new BackupError(reply.error);
    return reply.data;
  });

export const loadCounts = (signal: AbortSignal) => ask(signal, countsAction);

/* ---------- backup ---------- */

export interface Backup {
  file: Blob;
  name: string;
  counts: Counts;
  /** files that were already gone from the server */
  missing: number;
}

const filesOf = (content: Content) =>
  content.messages.filter(
    (m): m is MessageRow & { file_path: string; file_type: string } =>
      !!m.file_path,
  );

/** The rows, and for the nth message with a file its bytes; none if it was gone. */
async function readContent(file: BackupFile) {
  const parsed = contentSchema.safeParse(
    JSON.parse(new TextDecoder().decode(await file.read(0))),
  );
  if (!parsed.success || file.count !== filesOf(parsed.data).length + 1)
    throw new BackupError("File adhoori ya kharab hai");
  return parsed.data;
}

export async function makeBackup(
  { code, password }: { code: string; password: string },
  signal: AbortSignal,
  report: Report,
): Promise<Backup> {
  const total = (await loadCounts(signal)).messages;
  const messages: MessageRow[] = [];
  for (let page = PAGE; page === PAGE; ) {
    report({ label: "Messages", done: messages.length, total });
    const rows = await ask(signal, (token) =>
      readMessagesAction(token, code, messages.length),
    );
    messages.push(...rows);
    page = rows.length;
  }
  const people = await ask(signal, (token) => readPeopleAction(token, code));
  const createdAt = new Date();
  const content: Content = {
    version: 1,
    createdAt: createdAt.toISOString(),
    ...people,
    messages,
  };

  const out = await createBackupFile(password);
  await out.add(new TextEncoder().encode(JSON.stringify(content)));
  const files = filesOf(content);
  const links = (part: typeof files) =>
    ask(signal, (token) =>
      readFilesAction(
        token,
        code,
        part.map((m) => m.file_path),
      ),
    );
  let missing = 0;
  // one at a time: a phone could not hold many of them in memory
  for (let i = 0; i < files.length; i += MAX_LINKS) {
    const part = files.slice(i, i + MAX_LINKS);
    for (const [n, url] of (await links(part)).entries()) {
      report({ label: "Files", done: i + n, total: files.length });
      const bytes = await withLink(
        url,
        async () => (await links([part[n]]))[0],
        (link) => download(link, signal),
        signal,
      );
      if (!bytes) missing++;
      await out.add(bytes ?? new ArrayBuffer(0));
    }
  }

  // nothing may be deleted because of a backup that cannot be opened again
  const file = out.finish();
  const written = await openBackupFile(file, password);
  const read = await readContent(written);
  let empty = 0;
  for (const [i, m] of filesOf(read).entries()) {
    report({ label: "Backup ki jaanch", done: i, total: files.length });
    signal.throwIfAborted();
    const size = (await written.read(i + 1)).byteLength;
    if (!size) empty++;
    else if (size !== m.file_size)
      throw new BackupError("Backup sahi nahi bana");
  }
  const counts = countsOf(read);
  if (empty !== missing || counts.messages !== messages.length)
    throw new BackupError("Backup sahi nahi bana");
  signal.throwIfAborted();
  const two = (n: number) => String(n).padStart(2, "0");
  const day = [
    createdAt.getFullYear(),
    two(createdAt.getMonth() + 1),
    two(createdAt.getDate()),
    // two of one day must not be mixed up
    two(createdAt.getHours()) + two(createdAt.getMinutes()),
  ].join("-");
  return { file, name: `puzzle-kingdom-${day}.pkb`, counts, missing };
}

/**
 * Uses a link, and a new one for each further try: before its turn came, the first
 * may have run out. Undefined when there is no link, as nothing is left to do.
 */
async function withLink<T>(
  first: string | null,
  renew: () => Promise<string | null>,
  use: (link: string) => Promise<T>,
  signal: AbortSignal,
) {
  let link: string | null | undefined = first;
  return again(signal, async () => {
    if (link === undefined) link = await renew();
    const now = link;
    link = undefined;
    return now === null ? undefined : use(now);
  });
}

async function download(url: string, signal: AbortSignal) {
  const res = await fetch(url, { cache: "no-store", signal });
  if (!res.ok) throw new Error(`Download: ${res.status}`);
  return res.arrayBuffer();
}

export function saveBackup({ file, name }: Backup) {
  // never over the game, after a lock
  if (session()) saveAs(file, name);
}

/* ---------- reset ---------- */

export async function resetAll(
  code: string,
  options: { backup: Counts | null; testTeam: boolean },
) {
  const now = session();
  if (!now) throw new Error("Not signed in");
  // not repeated by itself: a lost answer may mean that it is done
  const reply = await resetAction(now.token, code, options).catch(() => {
    throw new BackupError(
      "Server se jawab nahi aaya. Upar ki ginti dekho: shayad reset ho chuka hai. Apni backup file sambhal kar rakho.",
    );
  });
  if ("error" in reply) throw new BackupError(reply.error);
  await chatStore.refresh().catch(chatStore.catchUp);
  return reply.data;
}

/* ---------- import ---------- */

export interface Opened {
  file: BackupFile;
  content: Content;
  counts: Counts;
}

export async function openBackup(
  file: Blob,
  password: string,
): Promise<Opened> {
  const opened = await openBackupFile(file, password);
  const content = await readContent(opened);
  return { file: opened, content, counts: countsOf(content) };
}

/** Splits rows into requests the server accepts. */
export function* chunks<T>(rows: T[]) {
  const encoder = new TextEncoder();
  let chunk: T[] = [];
  let size = 0;
  for (const row of rows) {
    const bytes = encoder.encode(JSON.stringify(row)).length;
    if (chunk.length === MAX_ROWS || size + bytes > MAX_REQUEST_BYTES) {
      yield chunk;
      chunk = [];
      size = 0;
    }
    chunk.push(row);
    size += bytes;
  }
  if (chunk.length) yield chunk;
}

/** Adds what is in the backup and not in the database. Safe to run again. */
export async function importBackup(
  { file, content }: Opened,
  code: string,
  signal: AbortSignal,
  report: Report,
) {
  const now = await ask(signal, (token) => readPeopleAction(token, code));
  const rows = remap(content, now);
  const add = async (part: ImportPart) => {
    await ask(signal, (token) => importRowsAction(token, code, part));
  };
  report({ label: "Members aur chats", done: 0, total: 1 });
  for (const part of chunks(rows.members))
    await add({ table: "profiles", rows: part });
  for (const part of chunks(rows.chats))
    await add({ table: "chats", rows: part });
  for (const part of chunks(rows.chatMembers))
    await add({ table: "chat_members", rows: part });

  // the files first, so that no message is ever without its file
  const files = filesOf({ ...content, messages: rows.messages });
  const links = (part: typeof files) =>
    ask(signal, (token) =>
      importFilesAction(
        token,
        code,
        part.map((m) => ({ id: m.id, path: m.file_path })),
      ),
    );
  for (let i = 0; i < files.length; i += MAX_LINKS) {
    const part = files.slice(i, i + MAX_LINKS);
    for (const [n, url] of (await links(part)).entries()) {
      report({ label: "Files", done: i + n, total: files.length });
      if (!url) continue;
      const bytes = await file.read(i + n + 1);
      if (!bytes.byteLength) continue;
      // no new link means that it arrived, and only the answer got lost
      await withLink(
        url,
        async () => (await links([part[n]]))[0],
        (link) => upload(link, bytes, part[n].file_type, signal),
        signal,
      );
    }
  }

  // oldest first, as they were read: a reply needs the message it answers
  let done = 0;
  for (const part of chunks(rows.messages)) {
    report({ label: "Messages", done, total: rows.messages.length });
    await add({ table: "messages", rows: part });
    done += part.length;
  }
  await chatStore.refresh().catch(chatStore.catchUp);
}

async function upload(
  url: string,
  bytes: ArrayBuffer,
  type: string,
  signal: AbortSignal,
) {
  const form = new FormData();
  form.append("cacheControl", "600");
  form.append("", new Blob([bytes], { type }));
  const res = await fetch(url, { method: "PUT", body: form, signal });
  if (!res.ok) throw new Error(`Upload: ${res.status}`);
}
