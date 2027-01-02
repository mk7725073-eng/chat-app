/*
  Backup, import and reset work on ALL data of the real project. So these tests
  never let such a request reach the server, and only ever use a wrong code, which
  the server would refuse. What the server does is covered by unit tests.
*/
import type { Page } from "@playwright/test";
import {
  createBackupFile,
  openBackupFile,
} from "../src/features/backup/services/backup-file";
import { type App, expect, test } from "./support/app";
import { actionArgs, onAction } from "./support/net";
import { CODE, db, type Member, type Team } from "./support/team";

const WRONG = "not-the-code";
const PASSWORD = "sona-chandi-42";

/** Ends every request that carries a code, and keeps what it asked for. */
async function block(page: Page) {
  const stopped: { id: string; args: unknown[] }[] = [];
  await onAction(
    page,
    (args) => args.length > 1,
    (route) => {
      const request = route.request();
      stopped.push({
        id: request.headers()["next-action"],
        args: actionArgs(request) ?? [],
      });
      return route.abort();
    },
  );
  return stopped;
}

const button = (app: App, name: string | RegExp) =>
  app.panel.getByRole("button", { name });
const field = (app: App, name: string | RegExp) => app.panel.getByLabel(name);

/** From the chat list: five taps on the title of the team list show the button. */
async function openData(app: App) {
  await button(app, "Team").click();
  await app.panel.getByText("Team members").click({ clickCount: 5 });
  await button(app, "Backup, import aur reset").click();
}

/** Signed in as a test admin, on the sheet, with dangerous requests blocked. */
async function openSheet(app: App, team: Team) {
  const stopped = await block(app.page);
  const admin = await team.member("Anna", { role: "admin" });
  await app.signIn(admin);
  await openData(app);
  await expect(app.panel.getByText(/^Abhi: \d+ members/)).toBeVisible();
  return { stopped, admin };
}

test("the button for it is hidden until five taps on the title", async ({
  app,
  team,
}) => {
  const entry = button(app, "Backup, import aur reset");
  const title = app.panel.getByText("Team members");
  const back = button(app, /^Back$/);
  await app.signIn(await team.member("Anna", { role: "admin" }));
  await button(app, "Team").click();
  await expect(button(app, "Member banao")).toBeVisible();
  await expect(entry).toHaveCount(0);
  await title.click({ clickCount: 4 });
  await app.page.waitForTimeout(1300);
  await title.click();
  await expect(entry).toHaveCount(0);

  await app.page.waitForTimeout(1300);
  await title.click({ clickCount: 5 });
  await expect(entry).toBeInViewport();
  // it stays while going in and back, and is gone after leaving the list
  await entry.click();
  await expect(app.panel.getByText(/^Abhi: \d+ members/)).toBeVisible();
  await back.click();
  await expect(entry).toBeVisible();
  await back.click();
  await button(app, "Team").click();
  await expect(button(app, "Member banao")).toBeVisible();
  await expect(entry).toHaveCount(0);
});

test("a reset asks for a backup first, and a backup needs a password", async ({
  app,
  team,
}) => {
  const { stopped } = await openSheet(app, team);
  await button(app, /Sab reset karo/).click();
  await expect(
    app.panel.getByText("Pehle poore data ka backup lena hai?"),
  ).toBeVisible();
  await button(app, "Haan, backup lekar reset").click();

  await button(app, "Backup banao").click();
  await expect(app.panel.getByRole("alert")).toHaveText([
    "Kam se kam 10 characters",
    "Apna code daalo",
  ]);
  await field(app, /naya password/).fill(PASSWORD);
  await field(app, "Wahi password dobara").fill("something-else");
  await field(app, /login code/).fill(WRONG);
  await expect(app.panel.getByRole("alert")).toHaveText([
    "Dono password match nahi hue",
  ]);
  expect(stopped).toEqual([]);

  // the backup does not work, so there is no way on to the reset
  await field(app, "Wahi password dobara").fill(PASSWORD);
  await button(app, "Backup banao").click();
  await expect(app.panel.getByText(/Nahi ho paya/)).toBeVisible();
  await expect(button(app, "Haan, sab delete karo")).toHaveCount(0);
  expect(stopped.length).toBeGreaterThan(0);
});

test("a reset without a backup asks twice, and says so when it got no answer", async ({
  app,
  team,
}) => {
  const { stopped } = await openSheet(app, team);
  const toLastQuestion = async () => {
    await button(app, /Sab reset karo/).click();
    await app.panel.getByLabel(/4 test users/).uncheck();
    await button(app, "Nahi, bina backup ke reset").click();
    await field(app, /login code/).fill(WRONG);
    await button(app, "Aage badho").click();
    await expect(
      app.panel.getByText("Pakka sab delete karna hai?"),
    ).toBeVisible();
  };
  await toLastQuestion();
  await button(app, "Nahi, rehne do").click();
  await expect(button(app, /Sab reset karo/)).toBeVisible();
  expect(stopped).toEqual([]);

  await toLastQuestion();
  await button(app, "Haan, sab delete karo").click();
  await expect(app.panel.getByText(/shayad reset ho chuka hai/)).toBeVisible();
  // it may be done even so: no second try with one tap
  await expect(button(app, "Haan, sab delete karo")).toHaveCount(0);
  await button(app, "Wapas").click();
  await expect(button(app, /Sab reset karo/)).toBeVisible();
  // once only, and with what was chosen
  expect(stopped.map((s) => s.args.slice(1))).toEqual([
    [WRONG, { backup: null, testTeam: false }],
  ]);
});

/** A backup of two made-up members, a chat and a message. */
async function backupFile() {
  const id = (n: number) =>
    `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const time = new Date("2027-01-01T06:00:00Z").toISOString();
  const member = (n: number) => ({
    id: id(n),
    uname: `zztest-old-${n}`,
    name: `Old ${n}`,
    role: "member",
    created_at: time,
  });
  const file = await createBackupFile(PASSWORD);
  await file.add(
    new TextEncoder().encode(
      JSON.stringify({
        version: 1,
        createdAt: time,
        members: [member(1), member(2)],
        chats: [
          {
            id: id(3),
            type: "group",
            name: "Old team",
            dm_key: null,
            created_by: id(1),
            created_at: time,
          },
        ],
        chatMembers: [{ chat_id: id(3), user_id: id(1), last_read_at: time }],
        messages: [
          {
            id: id(4),
            chat_id: id(3),
            sender_id: id(1),
            text: "purana",
            reply_to: null,
            created_at: time,
            deleted_at: null,
            file_path: null,
            file_name: null,
            file_type: null,
            file_size: null,
          },
        ],
      }),
    ),
  );
  const blob = file.finish();
  await openBackupFile(blob, PASSWORD);
  return Buffer.from(await blob.arrayBuffer());
}

test("an import opens only a whole backup with its password, and says what is in it", async ({
  app,
  team,
}) => {
  const { stopped } = await openSheet(app, team);
  await button(app, /Backup import karo/).click();
  await button(app, "File kholo").click();
  await expect(app.panel.getByRole("alert")).toHaveText([
    "Backup file chuno",
    "Backup ka password daalo",
    "Apna code daalo",
  ]);

  const good = await backupFile();
  const pick = (buffer: Buffer) =>
    field(app, /Backup file/).setInputFiles({
      name: "puzzle-kingdom-2027-01-01.pkb",
      mimeType: "application/octet-stream",
      buffer,
    });
  const problem = app.panel.getByRole("alert");
  await field(app, /login code/).fill(WRONG);
  await field(app, "Backup ka password").fill("wrong-password");
  await pick(Buffer.from("%PDF-1.7 a bill"));
  await button(app, "File kholo").click();
  await expect(problem).toHaveText("Ye backup file nahi hai");
  await pick(good.subarray(0, good.length - 5));
  await button(app, "File kholo").click();
  await expect(problem).toHaveText("File adhoori ya kharab hai");
  await pick(good);
  await button(app, "File kholo").click();
  await expect(problem).toHaveText("Backup ka password galat hai");

  await field(app, "Backup ka password").fill(PASSWORD);
  await button(app, "File kholo").click();
  await expect(app.panel.getByText(/1 Jan 2027 ka backup/)).toContainText(
    "2 members, 1 chats, 1 messages, 0 files",
  );
  expect(stopped).toEqual([]);
  await button(app, "Import karo").click();
  await expect(problem).toHaveText(/Nahi ho paya/);
});

test("a lock in the middle of a backup stops it", async ({
  app,
  page,
  team,
}) => {
  const admin = await team.member("Anna", { role: "admin" });
  let release = () => {};
  let waiting = 0;
  await onAction(
    page,
    (args) => args.length > 1,
    async (route) => {
      waiting++;
      await new Promise<void>((done) => {
        release = done;
      });
      await route.abort();
    },
  );
  let downloads = 0;
  page.on("download", () => downloads++);
  await app.signIn(admin);
  await openData(app);
  await button(app, /Backup lo/).click();
  await field(app, /naya password/).fill(PASSWORD);
  await field(app, "Wahi password dobara").fill(PASSWORD);
  await field(app, /login code/).fill(WRONG);
  await button(app, "Backup banao").click();
  await expect.poll(() => waiting).toBe(1);
  await expect(app.panel.getByText(/Ye screen khuli rakho/)).toBeVisible();
  await app.gameButton().click();
  await app.expectLocked();
  release();
  // it would try again after a second
  await page.waitForTimeout(2500);
  expect({ waiting, downloads }).toEqual({ waiting: 1, downloads: 0 });
});

/** Calls a server action the way an attacker would. */
async function call(baseURL: string | undefined, id: string, args: unknown[]) {
  const response = await fetch(`${baseURL}/`, {
    method: "POST",
    headers: {
      "Next-Action": id,
      Accept: "text/x-component",
      "Content-Type": "text/plain;charset=UTF-8",
      Origin: baseURL ?? "",
    },
    body: JSON.stringify(args),
  });
  const text = await response.text();
  return { failed: !response.ok || /^\d+:E\{/m.test(text), text };
}

async function tokenOf(app: App, member: Member) {
  let token = "";
  app.page.on("request", (request) => {
    const auth = request.headers().authorization ?? "";
    if (/\/rest\/v1\//.test(request.url())) token = auth.replace("Bearer ", "");
  });
  await app.signIn(member);
  expect(token).toMatch(/^ey/);
  return token;
}

test("a member finds no way to a backup, and an admin none without the code", async ({
  app,
  team,
  another,
  baseURL,
}) => {
  const { stopped } = await openSheet(app, team);
  await button(app, /Backup lo/).click();
  await field(app, /naya password/).fill(PASSWORD);
  await field(app, "Wahi password dobara").fill(PASSWORD);
  await field(app, /login code/).fill(WRONG);
  await button(app, "Backup banao").click();
  await expect.poll(() => stopped.length).toBeGreaterThan(0);
  // reading the messages: the first thing a backup does
  const [{ id, args }] = stopped;
  expect(args.slice(1)).toEqual([WRONG, 0]);

  const bob = await team.member("Bob");
  const other = await another();
  const token = await tokenOf(other, bob);
  await expect(other.panel).toBeVisible();
  await expect(button(other, "Team")).toHaveCount(0);
  const asMember = await call(baseURL, id, [token, CODE, 0]);
  expect(asMember.failed).toBe(true);
  expect(asMember.text).not.toContain("created_at");

  const withoutCode = await call(baseURL, id, [args[0], WRONG, 0]);
  expect(withoutCode.text).toContain("Aapka code galat hai");
  expect(withoutCode.text).not.toContain("created_at");
});

test("a member who is deleted while signed in is locked out", async ({
  app,
  team,
}) => {
  const bob = await team.member("Bob");
  await app.signIn(bob);
  const gone = await db.from("profiles").delete().eq("id", bob.id).select("id");
  expect(gone.data).toHaveLength(1);
  // not only after the next heartbeat, half a minute later
  await expect(app.panel).toHaveCount(0, { timeout: 10_000 });
  await app.expectLocked();
});
