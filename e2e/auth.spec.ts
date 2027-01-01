import type { Route } from "@playwright/test";
import { expect, test } from "./support/app";
import { isSignIn, onAction } from "./support/net";
import { CODE, db, hasSession } from "./support/team";

test("five taps on the app name open the sign-in, four do not", async ({
  app,
  page,
}) => {
  await app.open();
  await app.tapBrand(4);
  await page.waitForTimeout(1300);
  await expect(page.getByLabel("Player ID")).toHaveCount(0);
  await app.tapBrand(5);
  await expect(page.getByLabel("Player ID")).toBeVisible();
});

test("a wrong code is refused, the right one opens the panel", async ({
  app,
  page,
  team,
}) => {
  const anna = await team.member("Anna");
  await app.open();
  await app.tapBrand();
  await app.fillLogin(anna.uname, "wrong-code");
  await expect(app.alert).toHaveText("Invalid Player ID or code");
  await expect(page.getByLabel("Code", { exact: true })).toHaveValue("");
  expect(await hasSession(anna)).toBe(false);
  // the ID is not case sensitive
  await app.fillLogin(anna.uname.toUpperCase());
  await expect(app.panel).toBeVisible();
  expect(await hasSession(anna)).toBe(true);
});

test("five wrong codes make the sign-in wait", async ({ app, page, team }) => {
  const anna = await team.member("Anna");
  await app.open();
  await app.tapBrand();
  for (let i = 0; i < 5; i++) {
    await app.fillLogin(anna.uname, `wrong-${i}`);
    await expect(page.getByLabel("Code", { exact: true })).toHaveValue("");
  }
  await app.fillLogin(anna.uname);
  await expect(app.alert).toContainText("Too many attempts");
  await expect(app.panel).toHaveCount(0);
});

test("a broken connection is not called a wrong code, nor counted as one", async ({
  app,
  page,
  team,
}) => {
  const anna = await team.member("Anna");
  await app.open();
  await app.tapBrand();
  let tries = 0;
  await onAction(page, isSignIn, (route) => {
    tries++;
    return route.abort();
  });
  for (let i = 1; i <= 6; i++) {
    await app.fillLogin(anna.uname);
    await expect.poll(() => tries).toBe(i);
    await expect(app.alert).toContainText(/connection/i);
  }
  // the code stays in the box for the next try
  await expect(page.getByLabel("Code", { exact: true })).toHaveValue(CODE);
  await page.unrouteAll();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(app.panel).toBeVisible();
});

test("a disabled member cannot sign in", async ({ app, team }) => {
  const anna = await team.member("Anna", { active: false });
  await app.open();
  await app.tapBrand();
  await app.fillLogin(anna.uname);
  await expect(app.alert).toHaveText("Invalid Player ID or code");
});

test("a new member has to choose an own code first", async ({
  app,
  page,
  team,
  another,
}) => {
  const anna = await team.member("Anna", { must_change: true });
  await app.signIn(anna);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const fields = dialog.locator("input");
  await expect(fields).toHaveCount(2);
  await fields.nth(0).fill("short");
  await fields.nth(1).fill("short");
  await dialog.locator("button[type=submit]").click();
  await expect(dialog.getByRole("alert")).toContainText("Kam se kam 8");
  await fields.nth(0).fill("My-own-code-77");
  await fields.nth(1).fill("My-own-code-77");
  await dialog.locator("button[type=submit]").click();
  await expect(dialog).toHaveCount(0);

  const later = await another();
  await later.signIn(anna, "My-own-code-77");
  await expect(later.page.getByRole("dialog")).toHaveCount(0);
});

test("changing the code needs the current one", async ({ app, page, team }) => {
  const anna = await team.member("Anna");
  await app.signIn(anna);
  await app.panel.getByRole("button", { name: "Change code" }).click();
  const dialog = page.getByRole("dialog");
  const fields = dialog.locator("input");
  await expect(fields).toHaveCount(3);
  const submit = async (current: string) => {
    await fields.nth(0).fill(current);
    await fields.nth(1).fill("My-own-code-77");
    await fields.nth(2).fill("My-own-code-77");
    await dialog.locator("button[type=submit]").click();
  };
  await submit("not-my-code");
  await expect(dialog.getByRole("alert")).toContainText("Purana code galat");
  await submit(CODE);
  await expect(app.toast).toContainText("Code badal gaya");
});

test("a reload keeps the sign-in, a new tab does not have it", async ({
  app,
  page,
  team,
}) => {
  const anna = await team.member("Anna");
  await app.signIn(anna);
  await page.reload();
  await app.ready();
  // nothing of it shows until the five taps
  await expect(app.panel).toHaveCount(0);
  await app.tapBrand();
  await expect(app.panel).toBeVisible();

  const tab = await page.context().newPage();
  await tab.goto("/");
  await expect(tab.getByText("Loading games")).toBeHidden();
  await tab.locator("[data-brand]").click({ clickCount: 5 });
  await expect(tab.getByLabel("Player ID")).toBeVisible();
});

for (const [name, leave] of [
  ["Esc", "key"],
  ["the game button", "game"],
  ["the lock button", "lock"],
] as const)
  test(`${name} signs out and opens Match Blast`, async ({
    app,
    page,
    team,
  }) => {
    const anna = await team.member("Anna");
    await app.signIn(anna);
    if (leave === "key") await page.keyboard.press("Escape");
    if (leave === "game") await app.gameButton().click();
    if (leave === "lock") await app.lockButton().click();
    await app.expectLocked();
    await expect.poll(() => hasSession(anna)).toBe(false);
    await app.tapBrand();
    await expect(page.getByLabel("Player ID")).toBeVisible();
  });

test("signing in on a second device ends the first one", async ({
  app,
  team,
  another,
}) => {
  const anna = await team.member("Anna");
  await app.signIn(anna);
  const second = await another();
  await second.signIn(anna);
  await app.comeBack();
  await app.expectLocked();
  await expect(second.panel).toBeVisible();
});

test("a member disabled while signed in is out at once", async ({
  app,
  team,
}) => {
  const anna = await team.member("Anna");
  await app.signIn(anna);
  await expect(app.panel.getByText(`@${anna.uname}`)).toBeVisible();
  // the live connection needs a moment before it reports changes
  await app.page.waitForTimeout(3000);
  await db.from("profiles").update({ active: false }).eq("id", anna.id);
  await app.expectLocked();
});

test("hours without a touch do not sign out", async ({ app, page, team }) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  await team.dm(anna, bob);
  await page.clock.install();
  await app.signIn(anna);
  await page.clock.fastForward("03:00:00");
  await app.comeBack();
  await app.openChat(bob.name);
  await app.send("still here");
  await expect(app.message("still here")).toBeVisible();
  await expect(app.panel).toBeVisible();
});

test("a cancelled sign-in does not disturb the next one", async ({
  app,
  page,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  await team.dm(anna, bob);
  await app.open();
  const held: Route[] = [];
  await page.route("**/rpc/chat_sync", (route) =>
    held.length ? route.fallback() : held.push(route),
  );
  await app.tapBrand();
  await app.fillLogin(anna.uname);
  await expect.poll(() => held.length).toBe(1);
  await page.getByRole("button", { name: "Cancel" }).click();
  await app.tapBrand();
  await app.fillLogin(anna.uname);
  await expect(app.panel).toBeVisible();
  // the first one fails only now
  await held[0].abort();
  await page.waitForTimeout(1500);
  await expect(app.panel.locator(`[data-chat="${bob.name}"]`)).toBeVisible();
  expect(await hasSession(anna)).toBe(true);
});

test("tapping again while the panel is coming back does not sign out", async ({
  app,
  page,
  team,
}) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  await team.dm(anna, bob);
  await app.signIn(anna);
  await page.reload();
  await app.ready();
  await page.route("**/rpc/chat_sync", async (route) => {
    await page.waitForTimeout(1500);
    await route.fallback();
  });
  const loading = page.waitForRequest("**/rpc/chat_sync");
  await app.tapBrand();
  await loading;
  await app.tapBrand();
  await expect(app.panel.locator(`[data-chat="${bob.name}"]`)).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(app.panel).toBeVisible();
  await expect(page.getByLabel("Player ID")).toHaveCount(0);
  expect(await hasSession(anna)).toBe(true);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
