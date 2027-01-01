import type { Page } from "@playwright/test";
import { expect, test } from "./support/app";
import { pdf } from "./support/files";
import { actionArgs } from "./support/net";
import {
  db,
  messagesIn,
  PUBLISHABLE_KEY,
  SUPABASE_URL,
  storedFiles,
} from "./support/team";

/** Collects the ids of the server actions the page calls, and its token. */
function listen(page: Page) {
  const seen = { token: "", ids: {} as Record<string, string> };
  page.on("request", (request) => {
    const args = actionArgs(request);
    if (!args || typeof args[0] !== "string" || !args[0].startsWith("ey"))
      return;
    seen.token = args[0];
    const [, input] = args;
    const kind = Array.isArray(input)
      ? "links"
      : typeof input === "object"
        ? "post"
        : // the upload link is asked for before anything is deleted
          seen.ids.upload &&
            seen.ids.upload !== request.headers()["next-action"]
          ? "delete"
          : "upload";
    seen.ids[kind] = request.headers()["next-action"];
  });
  return seen;
}

test("someone outside a chat gets nothing out of it or into it", async ({
  app,
  page,
  team,
  baseURL,
}) => {
  const [anna, bob, eve] = await team.members("Anna", "Bob", "Eve");
  const [theirs, own] = await Promise.all([
    team.dm(anna, bob),
    team.dm(eve, bob),
  ]);
  const [secret] = await team.say(theirs, anna, "private");
  const file = await team.file(theirs, anna, {
    name: "private.pdf",
    type: "application/pdf",
    bytes: Buffer.from("%PDF private"),
  });

  // Eve uses the app normally first: real token, real action ids
  const seen = listen(page);
  await app.signIn(eve);
  await app.openChat(bob.name);
  await app.attach("Document", pdf("keep.pdf"));
  await app.sendPicked();
  await expect(app.messages).toHaveCount(1);
  await Promise.all([
    page.waitForEvent("download"),
    app.messages.getByLabel("Download keep.pdf").click(),
  ]);
  const keep = (await messagesIn(own))[0];
  await app.send("oops");
  await app.message("oops").hover();
  await app.message("oops").getByLabel("Delete for everyone").click();
  await app.message("oops").getByLabel(/Pakka/).click();
  await expect(app.message("Message delete kiya gaya")).toBeVisible();
  expect(Object.keys(seen.ids).sort()).toEqual([
    "delete",
    "links",
    "post",
    "upload",
  ]);

  const act = async (kind: string, input: unknown) => {
    const response = await fetch(`${baseURL}/`, {
      method: "POST",
      headers: {
        "Next-Action": seen.ids[kind],
        Accept: "text/x-component",
        "Content-Type": "text/plain;charset=UTF-8",
        Origin: baseURL ?? "",
      },
      body: JSON.stringify([seen.token, input]),
    });
    const text = await response.text();
    const failed = !response.ok || /^\d+:E\{/m.test(text);
    return { failed, text };
  };
  const rest = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${SUPABASE_URL}${path}`, {
      ...init,
      headers: {
        apikey: PUBLISHABLE_KEY,
        Authorization: `Bearer ${seen.token}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
    return { ok: response.ok, text: await response.text() };
  };
  const post = (path: string, chatId: string) => ({
    chatId,
    path,
    name: "x.pdf",
    text: "",
    replyTo: null,
  });

  await test.step("her own things work, so the calls below are valid", async () => {
    const links = await act("links", [keep.id]);
    expect(links.failed).toBe(false);
    expect(links.text).toContain("token=");
    expect((await act("upload", own)).failed).toBe(false);
    const read = await rest(`/rest/v1/messages?select=id&chat_id=eq.${own}`);
    expect(JSON.parse(read.text)).toHaveLength(2);
  });

  await test.step("server actions refuse", async () => {
    expect((await act("upload", theirs)).failed).toBe(true);
    expect((await act("links", [file.id, secret])).text).not.toContain(
      "token=",
    );
    expect((await act("post", post(file.path, theirs))).failed).toBe(true);
    expect((await act("post", post(file.path, own))).failed).toBe(true);
    const trick = `${own}/${eve.id}/../../${file.path}`;
    expect((await act("post", post(trick, own))).failed).toBe(true);
    await act("delete", secret);
    await act("delete", file.id);
  });

  await test.step("the database refuses", async () => {
    const insert = (body: object) =>
      rest("/rest/v1/messages", { method: "POST", body: JSON.stringify(body) });
    const mine = { chat_id: own, sender_id: eve.id };
    const tries = [
      insert({ chat_id: theirs, sender_id: eve.id, text: "hi" }),
      insert({ ...mine, sender_id: bob.id, text: "as Bob" }),
      insert({ ...mine, text: " " }),
      // a message that exists, by its id
      insert({ ...mine, id: secret, text: "taken over" }),
      insert({ ...mine, text: "backdated", created_at: "2020-01-01" }),
      insert({
        ...mine,
        text: "x",
        file_path: file.path,
        file_name: "a",
        file_type: "a/b",
        file_size: 1,
      }),
      rest(`/rest/v1/messages?id=eq.${keep.id}`, {
        method: "PATCH",
        body: JSON.stringify({ text: "edited" }),
      }),
      rest(`/rest/v1/profiles?id=eq.${eve.id}`, {
        method: "PATCH",
        body: JSON.stringify({ role: "admin" }),
      }),
      rest("/rest/v1/sessions?select=*"),
      rest("/rest/v1/credentials?select=*"),
      rest("/rest/v1/rpc/set_code", {
        method: "POST",
        body: JSON.stringify({ p_user: anna.id, p_code: "taken-over" }),
      }),
      rest("/rest/v1/rpc/change_code", {
        method: "POST",
        body: JSON.stringify({ p_user: anna.id, p_code: "taken-over" }),
      }),
      rest("/rest/v1/rpc/add_members", {
        method: "POST",
        body: JSON.stringify({ target: theirs, member_ids: [eve.id] }),
      }),
    ];
    const results = await Promise.all(tries);
    expect(results.map((r) => r.ok)).toEqual(results.map(() => false));
    for (const table of ["messages", "chat_members"]) {
      const read = await rest(
        `/rest/v1/${table}?select=*&chat_id=eq.${theirs}`,
      );
      expect(read.text, table).toBe("[]");
    }
    const sync = await rest("/rest/v1/rpc/chat_sync", {
      method: "POST",
      body: "{}",
    });
    expect(sync.ok).toBe(true);
    expect(sync.text).toContain(own);
    expect(sync.text).not.toContain(theirs);
  });

  await test.step("the file store refuses", async () => {
    const results = await Promise.all([
      rest(`/storage/v1/object/authenticated/chat-files/${file.path}`),
      rest(`/storage/v1/object/public/chat-files/${file.path}`),
      rest(`/storage/v1/object/chat-files/${own}/${eve.id}/zz`, {
        method: "POST",
        body: "x",
        headers: { "Content-Type": "text/plain" },
      }),
      rest(`/storage/v1/object/sign/chat-files/${file.path}`, {
        method: "POST",
        body: JSON.stringify({ expiresIn: 60 }),
      }),
    ]);
    expect(results.map((r) => r.ok)).toEqual([false, false, false, false]);
    const list = await rest("/storage/v1/object/list/chat-files", {
      method: "POST",
      body: JSON.stringify({ prefix: theirs }),
    });
    expect(list.text).not.toContain(anna.id);
  });

  await test.step("nothing of theirs has changed", async () => {
    expect((await messagesIn(theirs)).map((m) => m.text)).toEqual([
      "private",
      "",
    ]);
    expect(await storedFiles(theirs, anna)).toHaveLength(1);
    expect(await messagesIn(own)).toHaveLength(2);
  });

  await test.step("after the lock the token is worth nothing", async () => {
    await app.lockButton().click();
    await app.expectLocked();
    await expect
      .poll(
        async () =>
          (await rest(`/rest/v1/messages?select=id&chat_id=eq.${own}`)).text,
      )
      .toBe("[]");
    expect((await act("links", [keep.id])).failed).toBe(true);
  });
});

test("a temporary code opens no chats", async ({ app, page, team }) => {
  const [bob] = await team.members("Bob");
  const anna = await team.member("Anna", { must_change: true });
  const chat = await team.dm(anna, bob);
  await team.say(chat, bob, "not yet");
  await app.signIn(anna);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(app.panel.locator("[data-chat]")).toHaveCount(0);
});

test("without signing in the database shows nothing", async ({ team }) => {
  const [anna, bob] = await team.members("Anna", "Bob");
  const chat = await team.dm(anna, bob);
  await team.say(chat, bob, "private");
  for (const table of ["profiles", "chats", "chat_members", "messages"]) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*`, {
      headers: { apikey: PUBLISHABLE_KEY },
    });
    expect(response.ok, table).toBe(false);
  }
  const { data } = await db.storage.getBucket("chat-files");
  expect(data?.public).toBe(false);
});
