import { expect, it } from "vitest";
import { createBackupFile, openBackupFile } from "./backup-file";

const bytes = (text: string) => new TextEncoder().encode(text);
const text = (data: ArrayBuffer) => new TextDecoder().decode(data);
const PASSWORD = "sona-chandi-42";

async function make(...records: string[]) {
  const file = await createBackupFile(PASSWORD);
  for (const record of records) await file.add(bytes(record));
  return file.finish();
}

it("gives back what was put in, and hides it without the password", async () => {
  const file = await make("Anna ❤️ Bob", "", "photo");
  const opened = await openBackupFile(file, PASSWORD);
  expect(opened.count).toBe(3);
  // in any order
  expect(text(await opened.read(2))).toBe("photo");
  expect(text(await opened.read(0))).toBe("Anna ❤️ Bob");
  expect((await opened.read(1)).byteLength).toBe(0);
  expect(await file.text()).not.toContain("photo");
  // the same content never looks the same twice
  expect(await (await make("photo")).text()).not.toBe(
    await (await make("photo")).text(),
  );
});

it("refuses a wrong password and other files", async () => {
  const file = await make("secret");
  await expect(openBackupFile(file, "sona-chandi-43")).rejects.toThrow(
    "password galat",
  );
  await expect(
    openBackupFile(new Blob(["%PDF-1.7 something"]), PASSWORD),
  ).rejects.toThrow("Ye backup file nahi hai");
  await expect(openBackupFile(new Blob([]), PASSWORD)).rejects.toThrow(
    "Ye backup file nahi hai",
  );
});

it("accepts the same password typed on another keyboard", async () => {
  const file = await createBackupFile("caf\u00e9-pass");
  await file.add(bytes("x"));
  const opened = await openBackupFile(file.finish(), "cafe\u0301-pass");
  expect(text(await opened.read(0))).toBe("x");
});

it("notices a file that is cut off, wherever it was cut", async () => {
  const file = await make("one", "two");
  for (const end of [file.size - 1, file.size - 20, 60, 22, 20, 10])
    await expect(
      openBackupFile(file.slice(0, end), PASSWORD),
      `cut at ${end}`,
    ).rejects.toThrow("adhoori");
});

it("notices changed and swapped records", async () => {
  const good = new Uint8Array(await (await make("one", "two")).arrayBuffer());
  const changed = good.slice();
  changed[changed.length - 1] ^= 1;
  const opened = await openBackupFile(new Blob([changed]), PASSWORD);
  await expect(opened.read(1)).rejects.toThrow("kharab");

  const [head, size] = [20, (good.length - 20) / 2];
  const swapped = new Blob([
    good.slice(0, head),
    good.slice(head + size),
    good.slice(head, head + size),
  ]);
  await expect(openBackupFile(swapped, PASSWORD)).rejects.toThrow();
});
