import type { Page } from "@playwright/test";
import { expect, test } from "./support/app";

const SECRET = /\bchat|\bmessag|whatsapp|\bteam\b|inbox|conversation/i;

/** Everything a person could read or have read out, on the page and in its tab. */
const visible = (page: Page) =>
  page.evaluate(() =>
    [
      document.title,
      document.body.innerText,
      ...[...document.querySelectorAll("*")].flatMap((el) =>
        ["aria-label", "title", "alt", "placeholder"].map(
          (name) => el.getAttribute(name) ?? "",
        ),
      ),
    ].join("\n"),
  );

test("nothing outside the private area mentions a chat", async ({
  app,
  page,
}) => {
  await app.open({ bonus: true });
  await expect(page.getByRole("button", { name: /Claim/ })).toBeVisible();
  expect(await visible(page)).not.toMatch(SECRET);
  await page.getByRole("button", { name: /Claim/ }).click();
  for (const tab of ["home", "trophies", "settings"]) {
    await page.locator(`[data-tab=${tab}]`).click();
    expect(await visible(page), tab).not.toMatch(SECRET);
  }
  await page.getByRole("button", { name: "Redeem" }).click();
  expect(await visible(page), "redeem").not.toMatch(SECRET);
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.locator("[data-tab=home]").click();
  for (const game of ["puzzle", "memory", "crush", "catch"]) {
    await page.locator(`[data-game=${game}]`).last().click();
    await expect(page.locator("[data-back]")).toBeVisible();
    expect(await visible(page), game).not.toMatch(SECRET);
    await page.locator("[data-back]").click();
  }
  await app.tapBrand();
  await expect(page.getByLabel("Player ID")).toBeVisible();
  expect(await visible(page), "sign-in").not.toMatch(SECRET);
  await page.goto("/no-such-page");
  expect(await visible(page), "404").not.toMatch(SECRET);
});

test("locking leaves nothing behind", async ({ app, page, team }) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  await team.say(chat, bob, "zzsecret plan");
  await team.file(chat, bob, {
    name: "zzsecret.pdf",
    type: "application/pdf",
    bytes: Buffer.from("%PDF-1.4"),
  });
  await app.signIn(anna);
  await app.openChat(bob.name);
  await expect(app.message("zzsecret plan")).toBeVisible();
  await app.box.fill("zzsecret draft");
  await app.lockButton().click();
  await app.expectLocked();
  const left = await page.evaluate(() =>
    JSON.stringify([
      document.documentElement.outerHTML,
      { ...localStorage },
      { ...sessionStorage },
      performance.getEntriesByType("resource").map((e) => e.name),
      location.href,
    ]),
  );
  expect(left).not.toContain("zzsecret");
  expect(left).not.toContain("storage/v1");
  expect(left).not.toContain(bob.name);
  expect(left).not.toContain(anna.uname);
});

test("the panel is blurred while the page is hidden", async ({
  app,
  page,
  team,
}) => {
  await app.signIn(await team.member("Anna"));
  const hide = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => value,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await hide(true);
  await expect(app.panel).toHaveCSS("filter", "blur(14px)");
  await hide(false);
  await expect(app.panel).toHaveCSS("filter", "none");
});
