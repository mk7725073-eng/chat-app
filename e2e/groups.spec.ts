import { expect, test } from "./support/app";
import { isLoad } from "./support/net";
import { CODE, db, messagesIn } from "./support/team";

test("a group is made, shows up live and takes new members", async ({
  app,
  page,
  team,
  another,
}) => {
  const [anna, bob, cara] = await team.members("Anna", "Bob", "Cara");
  const other = await another();
  await Promise.all([app.signIn(anna), other.signIn(bob)]);
  await app.panel.getByRole("button", { name: "New chat" }).click();
  await page.getByRole("button", { name: "Naya group banao" }).click();
  await page.getByRole("button", { name: "Group banao", exact: true }).click();
  await expect(app.panel.getByRole("alert")).not.toBeEmpty();
  await page.getByLabel("Group ka naam").fill("Polish team");
  await app.panel.locator(`[data-person="${bob.uname}"]`).click();
  await page.getByRole("button", { name: "Group banao", exact: true }).click();
  await expect(app.box).toBeVisible();
  await expect(
    app.panel.getByText(`${anna.name} ne group "Polish team" banaya`).last(),
  ).toBeVisible();

  await other.openChat("Polish team");
  await app.send("sab aa gaye?");
  await expect(other.message("sab aa gaye?")).toContainText(anna.name);

  await app.panel
    .getByRole("button", { name: /^Polish team/ })
    .last()
    .click();
  await app.panel.locator(`[data-person="${cara.uname}"]`).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(
    other.panel.getByText(`${anna.name} ne ${cara.name} ko joda`).last(),
  ).toBeVisible();
});

test("a personal chat is the same one from both sides", async ({
  app,
  team,
  another,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const other = await another();
  await Promise.all([app.signIn(anna), other.signIn(bob)]);
  for (const [who, whom] of [
    [app, bob],
    [other, anna],
  ] as const) {
    await who.panel.getByRole("button", { name: "New chat" }).click();
    await who.panel.locator(`[data-person="${whom.uname}"]`).click();
    await expect(who.box).toBeVisible();
  }
  await app.send("one chat");
  await expect(other.message("one chat")).toBeVisible();
  const chats = await db
    .from("chats")
    .select("id")
    .in("created_by", [anna.id, bob.id]);
  expect(chats.data).toHaveLength(1);
});

test("a group that was made is not reported as failed when reloading fails", async ({
  app,
  page,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  await app.signIn(anna);
  await app.panel.getByRole("button", { name: "New chat" }).click();
  await page.getByRole("button", { name: "Naya group banao" }).click();
  await page.getByLabel("Group ka naam").fill("Once only");
  await app.panel.locator(`[data-person="${bob.uname}"]`).click();
  let broken = false;
  await page.route("**/rest/v1/**", async (route) => {
    if (/rpc\/create_group/.test(route.request().url())) {
      const response = await route.fetch();
      broken = true;
      return route.fulfill({ response });
    }
    return broken && isLoad(route.request())
      ? route.fulfill({ status: 500, json: { message: "down" } })
      : route.fallback();
  });
  await page.getByRole("button", { name: "Group banao", exact: true }).click();
  await expect.poll(() => broken).toBe(true);
  await page.waitForTimeout(1500);
  await expect(page.getByText("Group nahi bana")).toHaveCount(0);
});

test("the admin adds, disables and brings back a member", async ({
  app,
  page,
  team,
  another,
}) => {
  const boss = await team.member("Boss", { role: "admin" });
  await app.signIn(boss);
  await app.panel.getByRole("button", { name: "Team" }).click();
  const uname = `${team.tag}-dev`;
  await page.getByLabel(/^Naam/).fill("Dev Zztest");
  await page.getByLabel(/^Player ID \(/).fill(uname);
  await page.getByLabel(/^Temporary code/).fill("temp-123");
  await page.getByRole("button", { name: "Member banao" }).click();
  await expect(page.getByTestId("created")).toContainText(uname);
  const row = app.panel.locator(`[data-member="${uname}"]`);
  await expect(row).toContainText("Naya");

  // the same ID again is refused
  await page.getByLabel(/^Naam/).fill("Dev Two");
  await page.getByLabel(/^Player ID \(/).fill(uname);
  await page.getByLabel(/^Temporary code/).fill("temp-123");
  await page.getByRole("button", { name: "Member banao" }).click();
  await expect(app.panel.getByRole("alert")).toContainText("pehle se hai");

  // one tap only asks, and the question goes away by itself
  await row.getByRole("button", { name: "Disable" }).click();
  await expect(row.getByRole("button", { name: "Pakka?" })).toBeVisible();
  await expect(row.getByRole("button", { name: "Disable" })).toBeVisible({
    timeout: 6000,
  });
  await row.getByRole("button", { name: "Disable" }).click();
  await row.getByRole("button", { name: "Pakka?" }).click();
  await expect(row).toContainText("Disabled");

  await row.getByRole("button", { name: /Enable/ }).click();
  await row.getByLabel("Naya temporary code").fill("temp-456");
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row).toContainText("Naya");

  const dev = await another();
  await dev.signIn({ id: "", uname, name: "Dev Zztest" }, "temp-456");
  await expect(dev.page.getByRole("dialog")).toBeVisible();
});

test("a member has no team page", async ({ app, team }) => {
  await app.signIn(await team.member("Anna"));
  await expect(
    app.panel.getByRole("button", { name: "New chat" }),
  ).toBeVisible();
  await expect(app.panel.getByRole("button", { name: "Team" })).toHaveCount(0);
});

test("a disabled member does not hold back the blue ticks", async ({
  app,
  team,
  another,
}) => {
  const [anna, bob, gone] = await team.members("Anna", "Bob", "Gone");
  const chat = await team.group("Old group", [anna, bob, gone]);
  await db.from("profiles").update({ active: false }).eq("id", gone.id);
  const other = await another();
  await Promise.all([app.signIn(anna, CODE), other.signIn(bob)]);
  await app.openChat("Old group");
  await app.send("dekho");
  await expect.poll(async () => (await messagesIn(chat)).length).toBe(1);
  await other.openChat("Old group");
  await expect(app.message("dekho").getByLabel("Read by all")).toBeVisible();
});
