import { readFile } from "node:fs/promises";
import type { Page, Route } from "@playwright/test";
import { type App, expect, test } from "./support/app";
import { clip, pdf, photo, png } from "./support/files";
import { isPostFile, onAction } from "./support/net";
import { hasSession, messagesIn, storedFiles, type Team } from "./support/team";

/** Anna signed in with her chat with Bob open. */
async function start(app: App, team: Team) {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  await app.signIn(anna);
  await app.openChat(bob.name);
  return { anna, bob, chat };
}
const isPut = (url: string) => url.includes("/storage/v1/object/upload/sign/");
const uploads = (page: Page) => page.getByTestId("upload");

test("a photo is made smaller, arrives live and opens large", async ({
  app,
  page,
  team,
  another,
}) => {
  const { anna, bob, chat } = await start(app, team);
  const other = await another();
  await other.signIn(bob);
  await other.openChat(anna.name);
  await app.attach("Photos & videos", photo());
  await expect(page.getByLabel("Caption")).toBeVisible();
  await page.getByLabel("Caption").fill("naya design");
  await app.sendPicked();
  await expect(app.message("naya design")).toBeVisible();
  const [row] = await messagesIn(chat);
  expect(row).toMatchObject({
    file_type: "image/jpeg",
    file_name: "photo.jpg",
  });

  await other.message("naya design").getByLabel("Open photo").click();
  const large = other.page
    .getByRole("dialog", { name: "Photo" })
    .locator("img");
  await expect
    .poll(() => large.evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBe(1600);
  await other.page.getByRole("button", { name: "Close" }).click();
  await expect(other.page.getByRole("dialog")).toHaveCount(0);
});

test("several files go in order, the caption with the first", async ({
  app,
  page,
  team,
}) => {
  const { chat } = await start(app, team);
  await app.attach("Document", [pdf("one.pdf"), pdf("two.pdf"), pdf("x.pdf")]);
  await page.getByRole("button", { name: /^File 3/ }).click();
  await page.getByRole("button", { name: "Remove this file" }).click();
  await page.getByLabel("Caption").fill("bills");
  await app.sendPicked();
  await expect(app.messages).toHaveCount(2);
  await expect(uploads(page)).toHaveCount(0);
  const rows = await messagesIn(chat);
  expect(rows.map((r) => [r.file_name, r.text])).toEqual([
    ["one.pdf", "bills"],
    ["two.pdf", ""],
  ]);
});

test("a document downloads with its name and exact content", async ({
  app,
  page,
  team,
}) => {
  await start(app, team);
  const file = pdf("बिल 12 (final) 😀.pdf");
  await app.attach("Document", file);
  await app.sendPicked();
  const card = app.messages.getByRole("button", { name: /^Download/ });
  await expect(card).toContainText("PDF");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    card.click(),
  ]);
  expect(download.suggestedFilename()).toBe(file.name);
  expect(await readFile(await download.path())).toEqual(file.buffer);
});

test("a video plays in the chat", async ({ app, page, team }) => {
  await start(app, team);
  await app.attach("Photos & videos", await clip(page));
  await app.sendPicked();
  await app.messages.getByLabel("Play video").click();
  const video = page.getByRole("dialog", { name: "Video" }).locator("video");
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0);
});

test("a voice message is recorded, sent and can be played", async ({
  app,
  page,
  team,
}) => {
  const { chat } = await start(app, team);
  await app.panel.getByRole("button", { name: "Record a voice" }).click();
  await expect(page.getByTestId("recorded")).toHaveText("0:02");
  await page.getByRole("button", { name: "Send voice message" }).click();
  const audio = app.messages.locator("audio");
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => a.readyState))
    .toBeGreaterThan(0);
  expect((await messagesIn(chat))[0].file_type).toMatch(/^audio\//);

  // cancelling sends nothing
  await app.panel.getByRole("button", { name: "Record a voice" }).click();
  await expect(page.getByTestId("recorded")).toHaveText("0:01");
  await page.getByRole("button", { name: "Cancel recording" }).click();
  await expect(app.box).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await messagesIn(chat)).toHaveLength(1);
});

test("a recording cut off by the phone waits for a decision", async ({
  app,
  page,
  team,
}) => {
  await page.addInitScript(() => {
    const media = navigator.mediaDevices;
    const open = media.getUserMedia.bind(media);
    media.getUserMedia = async (wanted) => {
      const stream = await open(wanted);
      Object.assign(window, { zzmic: stream });
      return stream;
    };
  });
  const { chat } = await start(app, team);
  await app.panel.getByRole("button", { name: "Record a voice" }).click();
  await expect(page.getByTestId("recorded")).toHaveText("0:01");
  await page.evaluate(() => {
    const { zzmic } = window as unknown as { zzmic: MediaStream };
    for (const track of zzmic.getTracks()) track.stop();
  });
  await page.waitForTimeout(3000);
  expect(await messagesIn(chat)).toHaveLength(0);
  // what was recorded can still be sent
  await page.getByRole("button", { name: "Send voice message" }).click();
  await expect(app.messages.locator("audio")).toBeVisible();
});

test("files that cannot go say why, however long their name", async ({
  app,
  team,
}) => {
  await start(app, team);
  const long = `${"bahut lamba naam ".repeat(12)}.pdf`;
  await app.attach("Document", {
    name: long,
    mimeType: "application/pdf",
    buffer: Buffer.alloc(0),
  });
  await expect(app.toast).toHaveText(/^Khaali file/);
  const shown = await app.toast.evaluate((el) => {
    const range = document.createRange();
    const text = el.firstChild as Text;
    range.setStart(text, 0);
    range.setEnd(text, "Khaali file".length);
    return (
      range.getBoundingClientRect().right < el.getBoundingClientRect().right
    );
  });
  expect(shown).toBe(true);
  await expect(app.page.getByRole("dialog")).toHaveCount(0);
});

test("without a connection the file waits for another try", async ({
  app,
  page,
  team,
}) => {
  const { chat } = await start(app, team);
  await page.route(
    (url) => isPut(url.href),
    (route) => route.abort(),
  );
  await app.attach("Document", pdf());
  await app.sendPicked();
  await expect(uploads(page).getByRole("alert")).toContainText("Internet");
  await page.unrouteAll();
  await page.getByRole("button", { name: "Dobara bhejo" }).click();
  await expect(app.messages).toHaveCount(1);
  await expect(uploads(page)).toHaveCount(0);
  expect(await messagesIn(chat)).toHaveLength(1);
});

test("a lost answer does not send the file twice", async ({
  app,
  page,
  team,
}) => {
  const { anna, chat } = await start(app, team);
  let puts = 0;
  page.on("request", (r) => {
    if (r.method() === "PUT" && isPut(r.url())) puts++;
  });
  let lost = false;
  await onAction(page, isPostFile, async (route) => {
    if (lost) return route.fallback();
    lost = true;
    await route.fetch();
    return route.abort();
  });
  await app.attach("Document", pdf());
  await app.sendPicked();
  // it may notice by itself that the message is there, or ask for another try
  const retry = page.getByRole("button", { name: "Dobara bhejo" });
  await expect.poll(() => lost).toBe(true);
  await page.waitForTimeout(2000);
  if (await retry.isVisible()) await retry.click();
  await expect(uploads(page)).toHaveCount(0);
  await expect(app.messages).toHaveCount(1);
  expect(await messagesIn(chat)).toHaveLength(1);
  expect(await storedFiles(chat, anna)).toHaveLength(1);
  expect(puts).toBe(1);
});

test("a cancelled upload is never posted", async ({ app, page, team }) => {
  const { chat } = await start(app, team);
  await page.route(
    (url) => isPut(url.href),
    async (route) => {
      await new Promise((r) => setTimeout(r, 2000));
      await route.continue().catch(() => {});
    },
  );
  await app.attach("Document", pdf());
  await app.sendPicked();
  await page.getByRole("button", { name: "Cancel upload" }).click();
  await expect(uploads(page)).toHaveCount(0);
  await page.waitForTimeout(4000);
  expect(await messagesIn(chat)).toHaveLength(0);
});

test("locking in the middle of an upload drops it", async ({
  app,
  page,
  team,
}) => {
  const { anna, chat } = await start(app, team);
  await page.route(
    (url) => isPut(url.href),
    async (route) => {
      await new Promise((r) => setTimeout(r, 2000));
      await route.continue().catch(() => {});
    },
  );
  await app.attach("Document", pdf());
  await app.sendPicked();
  await expect(uploads(page)).toBeVisible();
  await app.gameButton().click();
  await app.expectLocked();
  await page.waitForTimeout(4000);
  expect(await messagesIn(chat)).toHaveLength(0);
  expect(await hasSession(anna)).toBe(false);
});

test("an upload goes on while another chat is open", async ({
  app,
  page,
  team,
}) => {
  const [anna, bob, cara] = await team.members("Anna", "Bob", "Cara");
  const [one] = await Promise.all([team.dm(anna, bob), team.dm(anna, cara)]);
  await app.signIn(anna);
  await app.openChat(bob.name);
  await app.attach("Document", pdf());
  await app.sendPicked();
  await app.openChat(cara.name);
  await expect(uploads(page)).toHaveCount(0);
  await expect.poll(async () => (await messagesIn(one)).length).toBe(1);
});

test("a deleted file is really gone", async ({ app, team, another }) => {
  const { anna, bob, chat } = await start(app, team);
  await app.attach("Document", pdf());
  await app.sendPicked();
  await expect(app.messages).toHaveCount(1);
  expect(await storedFiles(chat, anna)).toHaveLength(1);
  const other = await another();
  await other.signIn(bob);
  await other.openChat(anna.name);
  await expect(other.messages.getByLabel(/^Download/)).toBeVisible();
  await other.messages.hover();
  await expect(other.messages.getByLabel("Delete for everyone")).toHaveCount(0);

  await app.messages.hover();
  await app.messages.getByLabel("Delete for everyone").click();
  await app.messages.getByLabel(/Pakka/).click();
  await expect(other.messages).toContainText("Message delete kiya gaya");
  await expect(other.messages.getByLabel(/^Download/)).toHaveCount(0);
  expect(await storedFiles(chat, anna)).toHaveLength(0);
});

test("links that ran out are renewed, again and again", async ({
  app,
  page,
  team,
}) => {
  const { chat } = await start(app, team);
  await app.panel.getByRole("button", { name: "Record a voice" }).click();
  await expect(page.getByTestId("recorded")).toHaveText("0:01");
  await page.getByRole("button", { name: "Send voice message" }).click();
  await expect.poll(async () => (await messagesIn(chat)).length).toBe(1);
  const audio = app.messages.locator("audio");
  const expired = new Set<string>();
  await page.route("**/storage/v1/object/sign/**", (route) =>
    expired.has(route.request().url())
      ? route.fulfill({ status: 400, body: "expired" })
      : route.fallback(),
  );
  for (let round = 1; round <= 3; round++) {
    await expect
      .poll(() => audio.evaluate((a: HTMLAudioElement) => a.readyState))
      .toBeGreaterThan(0);
    // links made in the same second are the same
    await page.waitForTimeout(1200);
    const old = await audio.evaluate((a: HTMLAudioElement) => a.src);
    expired.add(old);
    await audio.evaluate((a: HTMLAudioElement) => a.load());
    await expect(audio, `round ${round}`).not.toHaveAttribute("src", old);
  }
  await expect(app.messages).not.toContainText("load nahi hua");
});

test("a very large picture waits to be asked for", async ({
  app,
  page,
  team,
}) => {
  const { chat, bob } = await start(app, team);
  let loads = 0;
  page.on("request", (r) => {
    if (r.url().includes("/storage/v1/object/sign/")) loads++;
  });
  await team.file(chat, bob, {
    name: "scan.png",
    type: "image/png",
    bytes: png(200, 200, 4 * 1024 * 1024),
  });
  const card = app.messages.getByLabel("Open scan.png");
  await expect(card).toContainText("4.0 MB");
  await page.waitForTimeout(1500);
  expect(loads).toBe(0);
  await card.click();
  const large = page.getByRole("dialog", { name: "Photo" }).locator("img");
  await expect
    .poll(() => large.evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBe(200);
});

test("with a mouse there is no camera button", async ({ app, team }) => {
  await start(app, team);
  await app.panel.getByRole("button", { name: "Attach a file" }).click();
  await expect(app.panel.getByText("Document")).toBeVisible();
  await expect(app.panel.getByText("Camera")).toBeHidden();
});

test("a photo that does not load says so and can be tried again", async ({
  app,
  page,
  team,
}) => {
  const { chat, bob } = await start(app, team);
  const links = "**/storage/v1/object/sign/**";
  await page.route(links, (route) => route.fulfill({ status: 500 }));
  await team.file(chat, bob, {
    name: "a.png",
    type: "image/png",
    bytes: png(200, 100),
  });
  const again = app.messages.getByLabel("Load photo again");
  await expect(again).toContainText("Photo load nahi hui");
  await page.unroute(links);
  await again.click();
  await expect
    .poll(() =>
      app.messages
        .getByLabel("Open photo")
        .locator("img")
        .evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBe(200);
});

test("a file that is already being posted cannot be cancelled", async ({
  app,
  page,
  team,
}) => {
  const { chat } = await start(app, team);
  const held: Route[] = [];
  await onAction(page, isPostFile, (route) => held.push(route));
  await app.attach("Document", pdf());
  await app.sendPicked();
  await expect.poll(() => held.length).toBe(1);
  await expect(page.getByTestId("upload")).toBeVisible();
  await expect(page.getByLabel("Cancel upload")).toHaveCount(0);
  await held[0].continue();
  await expect(page.getByTestId("upload")).toHaveCount(0);
  await expect.poll(async () => (await messagesIn(chat)).length).toBe(1);
});
