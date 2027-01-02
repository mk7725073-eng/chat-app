/*
  The backup file. Pure: works on bytes, knows nothing about the chats.

    "PKB1" | 16 bytes salt | record | record | ...
    record = length (4 bytes) | 12 bytes iv | AES-256-GCM ciphertext

  The key comes from the password (PBKDF2). Each record is bound to its place, so
  records cannot be swapped, and is read on its own, so a phone never has to hold
  the whole file in memory.
*/

const MAGIC = "PKB1";
const SALT = 16;
const IV = 12;
const TAG = 16;
const ROUNDS = 600_000;

/** A reason worth showing as it is. */
export class BackupError extends Error {}

const broken = () => new BackupError("File adhoori ya kharab hai");

const random = (size: number) => crypto.getRandomValues(new Uint8Array(size));

function uint32(value: number) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
}

async function keyFrom(password: string, salt: BufferSource) {
  // browsers only offer this on https and localhost
  if (!crypto.subtle) throw new BackupError("Iske liye https chahiye");
  const secret = await crypto.subtle.importKey(
    "raw",
    // the same letters typed on another device can come as other code points
    new TextEncoder().encode(password.normalize("NFKC")),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS },
    secret,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function createBackupFile(password: string) {
  const salt = random(SALT);
  const key = await keyFrom(password, salt);
  const parts = [new Blob([MAGIC, salt])];
  return {
    async add(record: BufferSource) {
      const iv = random(IV);
      const sealed = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: uint32(parts.length - 1) },
        key,
        record,
      );
      parts.push(new Blob([uint32(IV + sealed.byteLength), iv, sealed]));
    },
    finish: () => new Blob(parts, { type: "application/octet-stream" }),
  };
}

export interface BackupFile {
  /** How many records there are. */
  count: number;
  read: (record: number) => Promise<ArrayBuffer>;
}

/** Checks the password and that the file is complete. */
export async function openBackupFile(
  file: Blob,
  password: string,
): Promise<BackupFile> {
  const bytes = (from: number, size: number) =>
    file.slice(from, from + size).arrayBuffer();
  if ((await file.slice(0, MAGIC.length).text()) !== MAGIC)
    throw new BackupError("Ye backup file nahi hai");

  const starts: [from: number, size: number][] = [];
  let at = MAGIC.length + SALT;
  while (at < file.size) {
    const head = await bytes(at, 4);
    const size = head.byteLength === 4 ? new DataView(head).getUint32(0) : 0;
    if (size < IV + TAG || at + 4 + size > file.size) throw broken();
    starts.push([at + 4, size]);
    at += 4 + size;
  }
  if (!starts.length) throw broken();

  const key = await keyFrom(password, await bytes(MAGIC.length, SALT));
  const read = async (record: number) => {
    const place = starts[record];
    if (!place) throw broken();
    const sealed = await bytes(...place);
    return crypto.subtle
      .decrypt(
        {
          name: "AES-GCM",
          iv: sealed.slice(0, IV),
          additionalData: uint32(record),
        },
        key,
        sealed.slice(IV),
      )
      .catch(() => {
        // the first record is opened at once, so that is where a wrong password shows
        throw record
          ? broken()
          : new BackupError("Backup ka password galat hai");
      });
  };
  await read(0);
  return { count: starts.length, read };
}
