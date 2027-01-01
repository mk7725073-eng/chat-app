import { type App, expect, test } from "./support/app";
import { pdf, photo } from "./support/files";
import { messagesIn } from "./support/team";

const sideways = (app: App) =>
  app.page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

/** The button that hides everything must always be the thing under the finger. */
async function expectGameButtonFree(app: App, where: string) {
  const free = await app.gameButton().evaluate((el) => {
    const b = el.getBoundingClientRect();
    return [
      [0.5, 0.5],
      [0.2, 0.5],
      [0.8, 0.5],
      [0.5, 0.2],
      [0.5, 0.8],
    ].every(([x, y]) =>
      el.contains(
        document.elementFromPoint(b.x + b.width * x, b.y + b.height * y),
      ),
    );
  });
  expect(free, `game button under ${where}`).toBe(true);
}

test("@smoke sign in, text, photo, lock", async ({ app, team, another }) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  const other = await another();
  await Promise.all([app.signIn(anna), other.signIn(bob)]);
  await app.openChat(bob.name);
  await app.send("phone se");
  await other.openChat(anna.name);
  await expect(other.message("phone se")).toBeVisible();
  await app.attach("Photos & videos", photo("camera.png", 2000, 3000));
  await app.sendPicked();
  const picture = other.messages.getByLabel("Open photo").locator("img");
  await expect
    .poll(() => picture.evaluate((i: HTMLImageElement) => i.naturalHeight))
    .toBe(1600);
  expect(await messagesIn(chat)).toHaveLength(2);
  await app.gameButton().click();
  await app.expectLocked();
});

test("@smoke the games fit the screen", async ({ app, page }) => {
  await app.open();
  expect(await sideways(app)).toBeLessThanOrEqual(0);
  for (const game of ["puzzle", "memory", "crush", "catch"]) {
    await page.locator(`[data-game=${game}]`).last().click();
    await expect(page.locator("[data-back]")).toBeVisible();
    expect(await sideways(app), game).toBeLessThanOrEqual(0);
    await page.locator("[data-back]").click();
  }
});

test("list, chat and back fit a narrow phone; nothing covers the game button", async ({
  app,
  page,
  team,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  await team.say(chat, bob, "a".repeat(300), "https://example.com/".repeat(12));
  await app.signIn(anna);
  await expectGameButtonFree(app, "the list");
  await app.openChat(bob.name);
  await expect(page.getByLabel("Search chats")).toBeHidden();
  await expect(app.box).toBeInViewport();
  await expect(app.box).toHaveCSS("font-size", "16px");
  expect(await sideways(app)).toBeLessThanOrEqual(0);
  const wide = await page
    .getByTestId("messages")
    .evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await expectGameButtonFree(app, "a chat");

  await app.attach("Photos & videos", [photo(), photo("b.png", 400, 900)]);
  await expect(page.getByLabel("Caption")).toBeInViewport();
  await expect(page.getByLabel("Caption")).toHaveCSS("font-size", "16px");
  await expectGameButtonFree(app, "the send preview");
  await app.sendPicked();
  await expect(app.messages.getByLabel("Open photo")).toHaveCount(2);
  await app.messages.getByLabel("Open photo").first().click();
  await expect(page.getByRole("dialog", { name: "Photo" })).toBeVisible();
  await expectGameButtonFree(app, "a photo");
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Back to chats" }).click();
  await expect(page.getByLabel("Search chats")).toBeVisible();
});

test("the camera is offered on a touch phone and its photo is sent", async ({
  app,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  await app.signIn(anna);
  await app.openChat(bob.name);
  await app.panel.getByRole("button", { name: "Attach a file" }).click();
  await expect(app.panel.getByText("Camera")).toBeVisible();
  const input = app.panel.getByLabel("Camera");
  await expect(input).toHaveAttribute("capture", "environment");
  await input.setInputFiles(photo("IMG_1.png"));
  await app.sendPicked();
  await expect(app.messages.getByLabel("Open photo")).toBeVisible();
  expect((await messagesIn(chat))[0].file_name).toBe("IMG_1.jpg");
});

test("message buttons can be seen and tapped without a mouse", async ({
  app,
  page,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  await team.say(chat, anna, "galat message");
  await app.signIn(anna);
  await app.openChat(bob.name);
  const message = app.message("galat message");
  await message.getByLabel("Reply").tap();
  await expect(page.getByLabel("Cancel reply")).toBeVisible();
  await message.getByLabel("Delete for everyone").tap();
  await message.getByLabel(/Pakka/).tap();
  await expect(app.message("Message delete kiya gaya")).toBeVisible();
});

test("the chat can be used on a phone held sideways", async ({
  app,
  page,
  team,
}) => {
  await page.setViewportSize({ width: 740, height: 360 });
  const [anna, bob] = await team.members("Anna", "Bob");
  await team.dm(anna, bob);
  await app.signIn(anna);
  await app.openChat(bob.name);
  await expect(app.box).toBeInViewport();
  await app.attach("Document", pdf());
  await expect(page.getByLabel("Caption")).toBeInViewport();
  await expectGameButtonFree(app, "the preview, sideways");
  await app.sendPicked();
  await expect(app.messages.getByLabel(/^Download/)).toBeVisible();
});

test("boards and the result fit a phone held sideways", async ({
  app,
  page,
}) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await app.open();
  const header = await page
    .locator("header")
    .evaluate((el: HTMLElement) => el.offsetHeight);
  for (const [game, board] of [
    ["puzzle", page.getByTestId("puzzle-board")],
    ["catch", page.getByTestId("catch-canvas")],
    ["crush", page.getByTestId("crush-board")],
    ["memory", page.locator("[data-ic]").first().locator("..")],
  ] as const) {
    await page.locator(`[data-game=${game}]`).last().click();
    await expect(board).toBeVisible();
    const height = await board.evaluate(
      (el) => (el as HTMLElement).offsetHeight,
    );
    expect(height + header, game).toBeLessThanOrEqual(360);
    if (game !== "memory") await page.locator("[data-back]").click();
  }
  const cards = page.locator("[data-ic]");
  const icons = await cards.evaluateAll((all) =>
    all.map((el) => el.getAttribute("data-ic")),
  );
  for (const icon of new Set(icons))
    for (const [i, other] of icons.entries())
      if (other === icon) await cards.nth(i).tap();
  const result = page.getByTestId("result");
  await expect(result).toBeVisible();
  // from its ribbon to its buttons, by scrolling if need be
  const ribbon = result.getByText("YOU WIN!");
  await ribbon.scrollIntoViewIfNeeded();
  await expect(ribbon).toBeInViewport({ ratio: 1 });
  await result.getByRole("button", { name: "Play Again" }).tap();
  await expect(result).toHaveCount(0);
});
