import { type App, expect, test } from "./support/app";
import { isLoad } from "./support/net";
import { db, messagesIn } from "./support/team";

const list = (app: App) => app.page.getByTestId("messages");
const scrollTop = (app: App) => list(app).evaluate((el) => el.scrollTop);

test("a text arrives live, with unread count and ticks", async ({
  app,
  team,
  another,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  await team.dm(anna, bob);
  const other = await another();
  await Promise.all([app.signIn(anna), other.signIn(bob)]);
  await app.openChat(bob.name);
  await app.send("Namaste 🙏");
  await expect(app.message("Namaste 🙏").getByLabel("Sent")).toBeVisible();
  await expect(app.box).toHaveValue("");

  const row = other.panel.locator(`[data-chat="${anna.name}"]`);
  await expect(row.getByTestId("unread")).toHaveText("1");
  await expect(row).toContainText("Namaste");
  await other.openChat(anna.name);
  await expect(other.message("Namaste 🙏")).toBeVisible();
  await expect(row.getByTestId("unread")).toHaveCount(0);
  await expect(
    app.message("Namaste 🙏").getByLabel("Read by all"),
  ).toBeVisible();

  // both have the chat open now: read as it arrives
  await other.send("Kaise ho?");
  await expect(app.message("Kaise ho?")).toBeVisible();
  await expect(
    other.message("Kaise ho?").getByLabel("Read by all"),
  ).toBeVisible();
});

test("replies, emoji and line breaks", async ({ app, page, team }) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  await team.say(chat, bob, "Kal milte hain?");
  await app.signIn(anna);
  await app.openChat(bob.name);
  await app.message("Kal milte hain?").hover();
  await app
    .message("Kal milte hain?")
    .getByRole("button", { name: "Reply" })
    .click();
  await expect(
    page.getByRole("button", { name: "Cancel reply" }),
  ).toBeVisible();
  await app.box.fill("Haan");
  await app.box.press("Shift+Enter");
  await app.box.pressSequentially("11 baje");
  await app.panel.getByRole("button", { name: "Emoji" }).click();
  await app.panel.getByRole("button", { name: "👍" }).click();
  await app.box.press("Enter");
  const sent = app.message("11 baje👍");
  await expect(sent).toContainText("Kal milte hain?");
  await expect(page.getByRole("button", { name: "Cancel reply" })).toHaveCount(
    0,
  );
  const stored = await messagesIn(chat);
  expect(stored.at(-1)?.text).toBe("Haan\n11 baje👍");
});

test("text is shown as text, never as HTML", async ({ app, page, team }) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  const evil = `<img src=x onerror="document.title='hacked'"><b>bold</b>`;
  await team.say(chat, bob, evil);
  await app.signIn(anna);
  await app.openChat(bob.name);
  await expect(app.message(evil)).toBeVisible();
  await expect(app.messages.locator("img[src=x]")).toHaveCount(0);
  await expect(page).toHaveTitle("Puzzle Kingdom");
});

test("search finds messages in a chat and across chats", async ({
  app,
  page,
  team,
}) => {
  const [anna, bob, cara] = await team.members("Anna", "Bob", "Cara");
  const [one, two] = await Promise.all([
    team.dm(anna, bob),
    team.dm(anna, cara),
  ]);
  await team.say(one, bob, "casting ready", "polish pending");
  await team.say(two, cara, "hello");
  await app.signIn(anna);
  await page.getByLabel("Search chats").fill("CASTING");
  await expect(app.panel.locator("[data-chat]")).toHaveCount(1);
  await app.openChat(bob.name);
  await app.panel.getByRole("button", { name: "Search in chat" }).click();
  await page.getByLabel("Search in this chat").fill("polish");
  await expect(app.messages).toHaveCount(1);
  await expect(app.messages.locator("mark")).toHaveText("polish");
  await page.getByLabel("Search in this chat").fill("nothing like this");
  await expect(page.getByText("Is chat mein yeh nahi mila")).toBeVisible();
});

test("a saved message is not reported as failed when reloading fails", async ({
  app,
  page,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  await app.signIn(anna);
  await app.openChat(bob.name);
  let broken = false;
  await page.route("**/rest/v1/**", async (route) => {
    if (broken && isLoad(route.request()))
      // unlike a broken connection, this is not tried again by the client
      return route.fulfill({ status: 500, json: { message: "down" } });
    if (/rest\/v1\/messages/.test(route.request().url())) {
      const response = await route.fetch();
      broken = true;
      return route.fulfill({ response });
    }
    return route.fallback();
  });
  await app.send("only once");
  await expect.poll(async () => (await messagesIn(chat)).length).toBe(1);
  await page.waitForTimeout(1500);
  await expect(app.toast).not.toContainText("nahi gaya");
  await expect(app.box).toHaveValue("");
  broken = false;
  await page.unrouteAll();
  await app.comeBack();
  await app.send("second");
  await expect(app.message("second")).toBeVisible();
  await expect(app.message("only once")).toHaveCount(1);
});

test("a failed message comes back without losing newer text", async ({
  app,
  page,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  await team.dm(anna, bob);
  await app.signIn(anna);
  await app.openChat(bob.name);
  await page.route("**/rest/v1/messages*", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await new Promise((r) => setTimeout(r, 1200));
    return route.abort();
  });
  await app.send("first text");
  await app.box.fill("second text");
  await expect(app.toast).toContainText("nahi gaya");
  await expect(app.box).toHaveValue(/first text[\s\S]*second text/);
});

test("an unsent text waits in its own chat until the lock", async ({
  app,
  team,
}) => {
  const [anna, bob, cara] = await team.members("Anna", "Bob", "Cara");
  await Promise.all([team.dm(anna, bob), team.dm(anna, cara)]);
  await app.signIn(anna);
  await app.openChat(bob.name);
  await app.box.fill("for Bob");
  await app.openChat(cara.name);
  await expect(app.box).toHaveValue("");
  await app.openChat(bob.name);
  await expect(app.box).toHaveValue("for Bob");

  await app.lockButton().click();
  await app.expectLocked();
  await app.tapBrand();
  await app.fillLogin(anna.uname);
  await app.openChat(bob.name);
  await expect(app.box).toHaveValue("");
});

test("a new message does not pull someone away from older ones", async ({
  app,
  page,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  await team.say(
    chat,
    bob,
    ...Array.from({ length: 60 }, (_, i) => `row ${i}`),
  );
  await app.signIn(anna);
  await app.openChat(bob.name);
  await expect(app.message("row 59")).toBeInViewport();
  // the live connection needs a moment before it reports changes
  await page.waitForTimeout(2500);
  await list(app).evaluate((el) => {
    el.scrollTop = 300;
  });
  await team.say(chat, bob, "fresh one");
  const jump = app.panel.getByRole("button", { name: /naya message/i });
  await expect(jump).toBeVisible();
  expect(await scrollTop(app)).toBe(300);
  await jump.click();
  await expect(app.message("fresh one")).toBeInViewport();
  await expect(jump).toHaveCount(0);
  // at the end it follows along
  await team.say(chat, bob, "fresh two");
  await expect(app.message("fresh two")).toBeInViewport();
});

test("scrolling up reaches messages older than the first load", async ({
  app,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  await team.say(
    chat,
    bob,
    ...Array.from({ length: 430 }, (_, i) => `row ${i}.`),
  );
  await app.signIn(anna);
  await app.openChat(bob.name);
  await expect(app.message("row 429.")).toBeInViewport();
  await expect(async () => {
    await list(app).evaluate((el) => {
      el.scrollTop = 0;
    });
    await expect(app.message("row 0.")).toBeVisible({
      timeout: 1500,
    });
  }).toPass({ timeout: 30_000 });
  await expect(app.messages).toHaveCount(430);
});

test("a deleted text is gone for both and no longer unread", async ({
  app,
  team,
  another,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  const other = await another();
  await Promise.all([app.signIn(anna), other.signIn(bob)]);
  await app.openChat(bob.name);
  await app.send("zzmistake");
  const row = other.panel.locator(`[data-chat="${anna.name}"]`);
  await expect(row.getByTestId("unread")).toHaveText("1");
  const mine = app.message("zzmistake");
  await mine.hover();
  await mine.getByRole("button", { name: "Delete for everyone" }).click();
  await mine.getByRole("button", { name: /Pakka/ }).click();
  await expect(app.message("Message delete kiya gaya")).toBeVisible();
  await expect(row).toContainText("Message delete kiya gaya");
  await expect(row.getByTestId("unread")).toHaveCount(0);
  expect((await messagesIn(chat))[0]).toMatchObject({ text: "" });
});

test("one message does not make everyone load everything again", async ({
  app,
  page,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  await app.signIn(anna);
  await app.openChat(bob.name);
  await page.waitForTimeout(3000);
  let loads = 0;
  page.on("request", (r) => {
    if (isLoad(r)) loads++;
  });
  await team.say(chat, bob, "ping");
  await expect(app.message("ping")).toBeVisible();
  await page.waitForTimeout(1500);
  expect(loads).toBe(0);
});

test("messages missed while the connection was gone come in afterwards", async ({
  app,
  page,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  let cut = () => {};
  let down = false;
  await page.routeWebSocket(/realtime/, (socket) => {
    if (down) return socket.close();
    const server = socket.connectToServer();
    cut = () => {
      server.close();
      socket.close();
    };
  });
  await app.signIn(anna);
  await app.openChat(bob.name);
  await page.waitForTimeout(2500);
  down = true;
  cut();
  await team.say(chat, bob, "while you were away");
  await page.waitForTimeout(1000);
  await expect(app.message("while you were away")).toHaveCount(0);
  down = false;
  await expect(app.message("while you were away")).toBeVisible({
    timeout: 30_000,
  });
  // and the live connection is back too
  await page.waitForTimeout(2500);
  await team.say(chat, bob, "welcome back");
  await expect(app.message("welcome back")).toBeVisible();
});

test("a small scroll up is not pulled back when the chat is drawn again", async ({
  app,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  await team.say(chat, anna, ...Array.from({ length: 30 }, (_, i) => `t${i}`));
  await app.signIn(anna);
  await app.openChat(bob.name);
  const fromEnd = () =>
    list(app).evaluate(
      (el) => el.scrollHeight - el.clientHeight - el.scrollTop,
    );
  await expect.poll(fromEnd).toBeLessThan(2);
  await list(app).evaluate((el) => {
    el.scrollTop -= 40;
  });
  const last = app.message("t26");
  await last.hover();
  await last.getByLabel("Delete for everyone").click();
  await expect(last.getByLabel(/Pakka/)).toBeVisible();
  expect(await fromEnd()).toBeGreaterThan(30);
});

test("a reply to a message that is not loaded still shows as a reply", async ({
  app,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  const ids = await team.say(
    chat,
    bob,
    ...Array.from({ length: 201 }, (_, i) => `nr ${i}`),
  );
  const { error } = await db.from("messages").insert({
    chat_id: chat,
    sender_id: bob.id,
    text: "jawab",
    reply_to: ids[0],
  });
  expect(error).toBeNull();
  await app.signIn(anna);
  await app.openChat(bob.name);
  await expect(app.message("jawab")).toContainText("Purana message");
});

for (const [name, losses] of [
  ["once, nobody notices", 1],
  ["twice, sending again does not double it", 2],
] as const)
  test(`when the answer to a text gets lost ${name}`, async ({
    app,
    page,
    team,
  }) => {
    const [anna, bob] = await team.members("Anna", "Bob");
    const chat = await team.dm(anna, bob);
    await app.signIn(anna);
    await app.openChat(bob.name);
    let lost = 0;
    await page.route("**/rest/v1/messages*", async (route) => {
      if (route.request().method() !== "POST" || lost === losses)
        return route.fallback();
      lost++;
      await route.fetch(); // it does arrive
      return route.abort();
    });
    await app.send("only once");
    if (losses === 2) {
      await expect(app.toast).toContainText("nahi gaya");
      await expect(app.box).toHaveValue("only once");
      await app.panel
        .getByRole("button", { name: "Send", exact: true })
        .click();
    }
    await expect(app.box).toHaveValue("");
    await expect(app.message("only once")).toBeVisible();
    await page.waitForTimeout(2500);
    if (losses === 1) await expect(app.toast).not.toContainText("nahi gaya");
    expect(lost).toBe(losses);
    await expect(app.message("only once")).toHaveCount(1);
    expect(await messagesIn(chat)).toHaveLength(1);
    // the same words typed anew are a new message
    await app.send("only once");
    await expect(app.message("only once")).toHaveCount(2);
  });
