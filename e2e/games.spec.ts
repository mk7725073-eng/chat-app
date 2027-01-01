import type { Page } from "@playwright/test";
import { expect, test } from "./support/app";

const stat = (page: Page, name: string) =>
  page.locator("dl > div", { hasText: name }).locator("dd");
const play = (page: Page, game: string) =>
  page.locator(`[data-game=${game}]`).last().click();
const result = (page: Page) => page.getByTestId("result");
const coins = (page: Page) =>
  page.getByTestId("coins").innerText().then(Number);

const setProfile = (page: Page, value: object) =>
  page.addInitScript((p) => {
    if (localStorage.getItem("pk_p")) return;
    const d = new Date();
    const lastBonus = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    localStorage.setItem("pk_p", JSON.stringify({ lastBonus, ...p }));
  }, value);

/** Turns over all pairs of Memory Flip; the cards name their picture. */
async function winMemory(page: Page) {
  const cards = page.locator("[data-ic]");
  await expect(cards).toHaveCount(16);
  const icons = await cards.evaluateAll((all) =>
    all.map((el) => el.getAttribute("data-ic")),
  );
  for (const icon of new Set(icons))
    for (const [i, other] of icons.entries())
      if (other === icon) await cards.nth(i).click();
  await expect(stat(page, "Pairs")).toHaveText("8/8");
}

/** The shortest list of tiles to tap on a 3x3 board; 9 is the gap. */
function solve(start: string) {
  const goal = "123456789";
  const from = new Map<string, [string, string]>();
  let edge = [start];
  while (edge.length && !from.has(goal) && start !== goal) {
    const next: string[] = [];
    for (const board of edge) {
      const gap = board.indexOf("9");
      for (const [dr, dc] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ]) {
        const r = Math.floor(gap / 3) + dr;
        const c = (gap % 3) + dc;
        if (r < 0 || r > 2 || c < 0 || c > 2) continue;
        const cells = [...board];
        const tile = cells[r * 3 + c];
        cells[gap] = tile;
        cells[r * 3 + c] = "9";
        const after = cells.join("");
        if (after === start || from.has(after)) continue;
        from.set(after, [board, tile]);
        next.push(after);
      }
    }
    edge = next;
  }
  const taps: string[] = [];
  for (let at = goal; at !== start; ) {
    const [before, tile] = from.get(at) as [string, string];
    taps.unshift(tile);
    at = before;
  }
  return taps;
}
const tiles = (page: Page) =>
  page.locator("[data-cell]").evaluateAll((all) =>
    all
      .map((el, v) => [Number(el.getAttribute("data-cell")), v + 1])
      .sort((a, b) => a[0] - b[0])
      .map(([, v]) => v)
      .join(""),
  );

test("every game opens and goes back", async ({ app, page }) => {
  await app.open();
  for (const [game, name] of [
    ["puzzle", "Slide Master"],
    ["memory", "Memory Flip"],
    ["crush", "Match Blast"],
    ["catch", "Star Catcher"],
  ]) {
    await play(page, game);
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await page.locator("[data-back]").click();
    await expect(page.getByText("All Games")).toBeVisible();
  }
});

test("winning Slide Master pays coins and keeps the best score", async ({
  app,
  page,
}) => {
  await app.open();
  await play(page, "puzzle");
  const taps = solve(await tiles(page));
  for (const tile of taps) await page.getByLabel(`Tile ${tile}`).click();
  await expect(result(page)).toContainText("YOU WIN!");
  await expect(result(page)).toContainText(`${taps.length} moves`);
  expect(await coins(page)).toBeGreaterThanOrEqual(90);
  await result(page).getByRole("button", { name: "Games" }).click();
  const card = page.locator("[data-game=puzzle]").last();
  await expect(card).toContainText(`${taps.length} moves`);
  const before = await coins(page);
  await page.reload();
  await app.ready();
  expect(await coins(page)).toBe(before);
});

test("Slide Master plays with the keyboard and has a 4x4 board", async ({
  app,
  page,
}) => {
  await app.open();
  await play(page, "puzzle");
  for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"])
    await page.keyboard.press(key);
  expect(Number(await stat(page, "Moves").innerText())).toBeGreaterThan(0);
  await page.getByRole("button", { name: "4×4" }).click();
  await expect(page.locator("[data-cell]")).toHaveCount(16);
  await expect(stat(page, "Moves")).toHaveText("0");
});

test("winning Memory Flip shows the result", async ({ app, page }) => {
  await app.open();
  await play(page, "memory");
  await winMemory(page);
  await expect(result(page)).toContainText("8 moves");
  await result(page).getByRole("button", { name: "Play Again" }).click();
  await expect(result(page)).toHaveCount(0);
  await expect(stat(page, "Pairs")).toHaveText("0/8");
});

test("Match Blast takes a move from the keyboard", async ({ app, page }) => {
  await app.open();
  await play(page, "crush");
  const board = page.getByTestId("crush-board");
  await board.focus();
  const moves = stat(page, "Moves");
  const all = await moves.innerText();
  await page.waitForTimeout(1500);
  // one swap after another along the rows, until one of them makes a match
  await page.keyboard.press("ArrowUp"); // shows the cursor in the middle
  for (let i = 0; i < 40 && (await moves.innerText()) === all; i++) {
    const row = i % 5 === 4;
    const way = Math.floor(i / 5) % 2 ? "ArrowRight" : "ArrowLeft";
    await page.keyboard.press("Enter");
    await page.keyboard.press(row ? "ArrowDown" : way);
    await page.waitForTimeout(900);
  }
  expect(await moves.innerText()).not.toBe(all);
  await expect.poll(() => stat(page, "Score").innerText()).not.toBe("0");
});

test("Star Catcher counts down, then runs", async ({ app, page }) => {
  await app.open();
  await play(page, "catch");
  await page.getByTestId("catch-canvas").click();
  await expect(page.getByText("GO!")).toBeVisible();
  await expect(stat(page, "Time")).toHaveText("42");
});

test("gift codes work once; reset clears the progress", async ({
  app,
  page,
}) => {
  await app.open();
  await page.locator("[data-tab=settings]").click();
  const redeem = async (code: string) => {
    await page.getByRole("button", { name: "Redeem" }).first().click();
    await page.getByLabel("Enter code").fill(code);
    await page.getByRole("dialog").locator("button[type=submit]").click();
  };
  await redeem("king100");
  await expect(page.getByTestId("coins")).toHaveText("100");
  await redeem("KING100");
  await expect(app.alert).toHaveText("Code already used");
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Reset" }).click();
  await page.getByRole("button", { name: "Sure? Tap again" }).click();
  await expect(page.getByTestId("coins")).toHaveText("0");
});

test("a game still running does not show over the chat", async ({
  app,
  page,
  team,
}) => {
  const anna = await team.member("Anna");
  await page.clock.install();
  await app.open();
  await play(page, "catch");
  await page.getByTestId("catch-canvas").click();
  await expect(stat(page, "Time")).toHaveText("44");
  await app.tapBrand();
  await app.fillLogin(anna.uname);
  await expect(app.panel).toBeVisible();
  await page.clock.runFor(50_000);
  await expect(result(page)).toHaveCount(0);
  await app.lockButton().click({ timeout: 5000 });
  await app.expectLocked();
});

test("leaving right after a win shows no result on the next screen", async ({
  app,
  page,
}) => {
  await app.open();
  await play(page, "memory");
  await winMemory(page);
  await page.locator("[data-back]").click({ timeout: 800 });
  await page.waitForTimeout(1800);
  await expect(result(page)).toHaveCount(0);
  // the win itself still counts
  expect(await coins(page)).toBeGreaterThan(0);
});

test("arrow keys in a text box or with Alt do not play", async ({
  app,
  page,
}) => {
  await app.open();
  await play(page, "catch");
  await app.tapBrand();
  await page.getByLabel("Player ID").fill("abc");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("Tap to Start")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.evaluate(() =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true }),
    ),
  );
  await page.waitForTimeout(300);
  await expect(page.getByText("Tap to Start")).toBeVisible();
});

test("a new day brings its bonus and challenge without a reload", async ({
  app,
  page,
}) => {
  await page.clock.install({ time: new Date(2027, 2, 10, 22, 0) });
  await app.open({ bonus: true });
  const bonus = page.getByRole("dialog", { name: "Daily bonus" });
  await expect(bonus).toContainText("Day 1 streak");
  await bonus.getByRole("button").click();
  await expect(bonus).toHaveCount(0);
  const challenge = page.locator("[data-game]").first();
  const first = await challenge.getAttribute("data-game");
  await page.clock.fastForward("03:00:00");
  await app.comeBack();
  await expect(bonus).toContainText("Day 2 streak");
  await bonus.getByRole("button").click();
  expect(await challenge.getAttribute("data-game")).not.toBe(first);
});

test("a bonus claimed after midnight counts for the day it was given", async ({
  app,
  page,
}) => {
  await page.clock.install({ time: new Date(2027, 2, 10, 23, 55) });
  await app.open({ bonus: true });
  const bonus = page.getByRole("dialog", { name: "Daily bonus" });
  await expect(bonus).toContainText("Day 1 streak");
  await page.clock.fastForward("20:00");
  await bonus.getByRole("button").click();
  await app.comeBack();
  await expect(bonus).toContainText("Day 2 streak");
});

test("two tabs add up their coins", async ({ app, page }) => {
  await app.open();
  const second = await page.context().newPage();
  await second.goto("/");
  await expect(second.getByText("Loading games")).toBeHidden();
  for (const [tab, code] of [
    [page, "BONUS50"],
    [second, "KING100"],
  ] as const) {
    await tab.locator("[data-tab=settings]").click();
    await tab.getByRole("button", { name: "Redeem" }).click();
    await tab.getByLabel("Enter code").fill(code);
    await tab.getByRole("dialog").locator("button[type=submit]").click();
    await expect(tab.getByRole("dialog")).toHaveCount(0);
  }
  await expect(second.getByTestId("coins")).toHaveText("150");
  await expect(page.getByTestId("coins")).toHaveText("150");
});

test("a second finger does not disturb a dragged tile", async ({
  app,
  page,
}) => {
  await app.open();
  await play(page, "puzzle");
  await page.evaluate(() => {
    const cell = (i: number) =>
      document.querySelector(`[data-cell="${i}"]`) as HTMLElement;
    const gap = Number(
      document.querySelector('[aria-label="Empty"]')?.getAttribute("data-cell"),
    );
    const from = gap % 3 ? gap - 1 : gap + 1;
    const way = gap % 3 ? 1 : -1;
    const far = [0, 2, 6, 8].find((i) => i !== gap && i !== from) as number;
    const at = (el: HTMLElement) => {
      const b = el.getBoundingClientRect();
      return [b.x + b.width / 2, b.y + b.height / 2];
    };
    const size = cell(from).offsetWidth;
    const fire = (
      type: string,
      id: number,
      x: number,
      y: number,
      el: Element,
    ) =>
      el.dispatchEvent(
        new PointerEvent(type, {
          pointerId: id,
          isPrimary: id === 1,
          clientX: x,
          clientY: y,
          bubbles: true,
        }),
      );
    const [x, y] = at(cell(from));
    const [x2, y2] = at(cell(far));
    fire("pointerdown", 1, x, y, cell(from));
    fire("pointermove", 1, x + way * size * 0.6, y, cell(from));
    fire("pointerdown", 2, x2, y2, cell(far));
    fire("pointerup", 2, x2, y2, cell(far));
    fire("pointerup", 1, x + way * size * 0.6, y, cell(from));
  });
  await expect(stat(page, "Moves")).toHaveText("1");
});

test("the level message is not cut off by an achievement", async ({
  app,
  page,
}) => {
  await setProfile(page, { xp: 95 });
  await app.open();
  await play(page, "memory");
  await winMemory(page);
  await expect(app.toast).toContainText("level 2");
  await page.waitForTimeout(1500);
  await expect(app.toast).toContainText("level 2");
  await expect(app.toast).toContainText("Achievement: Pehli Jeet");
});

test("the sound button brings back only what was on", async ({ app, page }) => {
  await app.open();
  await page.locator("[data-tab=settings]").click();
  const music = page.getByRole("button", { name: "Music" });
  const effects = page.getByRole("button", { name: "Sound effects" });
  await music.click();
  await page.getByRole("button", { name: "Sound on" }).click();
  await expect(effects).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Sound off" }).click();
  await expect(effects).toHaveAttribute("aria-pressed", "true");
  await expect(music).toHaveAttribute("aria-pressed", "false");
});

test("the countdown waits while the page is hidden", async ({ app, page }) => {
  await app.open();
  await play(page, "catch");
  await page.getByTestId("catch-canvas").click();
  await expect(page.locator(".countdown")).toHaveText("3");
  const hide = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => value,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await hide(true);
  await page.waitForTimeout(3500);
  await expect(page.locator(".countdown")).toBeVisible();
  await expect(stat(page, "Time")).toHaveText("45");
  await hide(false);
  await expect(stat(page, "Time")).toHaveText("43");
});

test("the games work with storage switched off", async ({ app, page }) => {
  await page.addInitScript(() => {
    for (const name of ["getItem", "setItem"] as const)
      Storage.prototype[name] = () => {
        throw new Error("blocked");
      };
  });
  await app.open({ bonus: true });
  await page.getByRole("button", { name: /Claim/ }).click();
  await expect(page.getByTestId("coins")).toHaveText("20");
  await play(page, "memory");
  await winMemory(page);
  await expect(result(page)).toBeVisible();
});

test("low effects switch the moving background off", async ({ app, page }) => {
  await app.open();
  const moving = page.locator(".bubble, .spark");
  await expect(moving).not.toHaveCount(0);
  await page.locator("[data-tab=settings]").click();
  await page.getByRole("button", { name: "low" }).click();
  await expect(moving).toHaveCount(0);
});

test("a round that ends behind the sign-in box does not block it", async ({
  app,
  page,
}) => {
  await page.clock.install();
  await app.open();
  await play(page, "catch");
  await page.getByTestId("catch-canvas").click();
  await expect(stat(page, "Time")).toHaveText("44");
  await app.tapBrand();
  await page.clock.runFor(50_000);
  await expect(result(page)).toHaveCount(0);
  await page.getByLabel("Player ID").fill("abc", { timeout: 5000 });
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(result(page)).toBeVisible();
});

test("one swipe is one move", async ({ app, page }) => {
  await app.open();
  await play(page, "puzzle");
  const cellOf = async (name: string) =>
    Number(
      await page.getByLabel(name, { exact: true }).getAttribute("data-cell"),
    );
  const gap = await cellOf("Empty");
  const [row, col] = [Math.floor(gap / 3), gap % 3];
  // diagonal to the gap: after the swipe this tile is next to it
  const [r, c] = [row ? row - 1 : 1, col ? col - 1 : 1];
  const tile = page.locator(`[data-cell="${r * 3 + c}"]`);
  await expect(tile).toBeVisible();
  const box = await tile.boundingBox();
  if (!box) throw new Error("no tile");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + (row > r ? 40 : -40), { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  await expect(stat(page, "Moves")).toHaveText("1");
});

test("the daily bonus is paid once, however many tabs show it", async ({
  app,
  page,
}) => {
  await app.open({ bonus: true });
  const second = await page.context().newPage();
  await second.goto("/");
  const popup = (tab: Page) => tab.getByRole("dialog", { name: "Daily bonus" });
  await expect(popup(page)).toBeVisible();
  await expect(popup(second)).toBeVisible();
  await popup(second).getByRole("button").click();
  await expect(popup(second)).toHaveCount(0);
  const paid = await coins(second);
  expect(paid).toBeGreaterThan(0);
  await popup(page).getByRole("button").click();
  await expect(popup(page)).toHaveCount(0);
  expect(await coins(page)).toBe(paid);
});
