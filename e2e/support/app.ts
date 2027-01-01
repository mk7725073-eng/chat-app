import type { Locator, Page } from "@playwright/test";
import { test as base, expect } from "@playwright/test";
import { CODE, type Member, Team } from "./team";

export { expect };

/** The app in one browser page, driven the way a person would. */
export class App {
  readonly panel: Locator;
  readonly messages: Locator;
  readonly box: Locator;
  readonly toast: Locator;
  /** The problem shown in an open popup. */
  readonly alert: Locator;
  readonly errors: string[] = [];

  constructor(readonly page: Page) {
    this.panel = page.getByRole("region", { name: "Panel" });
    this.messages = page.getByTestId("messages").locator("[data-msg]");
    this.box = page.getByRole("textbox", { name: "Message" });
    this.toast = page.locator("output");
    this.alert = page.getByRole("dialog").getByRole("alert");
    page.on("pageerror", (e) => this.errors.push(e.message));
  }

  /** Opens the home screen. Today's bonus counts as claimed unless `bonus`. */
  async open({ bonus = false } = {}) {
    if (!bonus)
      await this.page.addInitScript(() => {
        if (localStorage.getItem("pk_p")) return;
        const d = new Date();
        const lastBonus = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
        localStorage.setItem("pk_p", JSON.stringify({ lastBonus }));
      });
    await this.page.goto("/");
    await this.ready();
  }
  async ready() {
    await expect(this.page.getByText("Loading games")).toBeHidden();
  }

  tapBrand = (times = 5) =>
    this.page.locator("[data-brand]").click({ clickCount: times });

  async fillLogin(id: string, code = CODE) {
    await this.page.getByLabel("Player ID").fill(id);
    await this.page.getByLabel("Code", { exact: true }).fill(code);
    await this.page.getByRole("button", { name: "Sign in" }).click();
  }

  async signIn(member: Member, code = CODE) {
    await this.open();
    await this.tapBrand();
    await this.fillLogin(member.uname, code);
    await expect(this.panel).toBeVisible();
  }

  /** `title`: a member's or a group's name. */
  async openChat(title: string) {
    await this.panel.locator(`[data-chat="${title}"]`).click();
    await expect(this.box).toBeVisible();
  }

  async send(text: string) {
    await this.box.fill(text);
    await this.panel.getByRole("button", { name: "Send", exact: true }).click();
  }

  message = (text: string) => this.messages.filter({ hasText: text });

  lockButton = () => this.panel.getByRole("button", { name: "Lock" });
  gameButton = () =>
    this.page.getByRole("button", { name: "Play", exact: true });

  /** Locked: the chat is gone and Match Blast is on screen. */
  async expectLocked() {
    await expect(this.page.getByTestId("crush-board")).toBeVisible();
    await expect(this.panel).toHaveCount(0);
  }

  /** Files picked in the attach menu, as far as the preview. */
  async attach(
    choice: "Photos & videos" | "Camera" | "Document",
    files: Parameters<Locator["setInputFiles"]>[0],
  ) {
    await this.panel.getByRole("button", { name: "Attach a file" }).click();
    await this.panel.getByLabel(choice).setInputFiles(files);
  }
  sendPicked = () =>
    this.panel
      .getByRole("dialog", { name: "Send files" })
      .getByRole("button", { name: /^Send/ })
      .click();

  /** Makes the page check its session and the date, as on coming back to it. */
  comeBack = () =>
    this.page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
}

export const test = base.extend<{
  team: Team;
  app: App;
  /** Another person's browser. */
  another: () => Promise<App>;
}>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright needs the pattern
  team: async ({}, use) => {
    const team = new Team();
    await use(team);
    await team.remove();
  },
  app: async ({ page }, use) => {
    const app = new App(page);
    await use(app);
    expect(app.errors, "errors in the page").toEqual([]);
  },
  another: async ({ browser, contextOptions, baseURL }, use) => {
    const open: { close: () => Promise<void> }[] = [];
    await use(async () => {
      const context = await browser.newContext({ ...contextOptions, baseURL });
      open.push(context);
      return new App(await context.newPage());
    });
    for (const context of open) await context.close();
  },
});
