/* Broken connections, and calls to the server actions as an attacker would make them. */
import type { Page, Request, Route } from "@playwright/test";

/** What a server action was called with; the sign-in token is always first. */
export function actionArgs(request: Request): unknown[] | null {
  if (!request.headers()["next-action"]) return null;
  try {
    return JSON.parse(request.postData() ?? "");
  } catch {
    return null;
  }
}

/** Runs `handle` for each server action call that `match` accepts. */
export const onAction = (
  page: Page,
  match: (args: unknown[]) => boolean,
  handle: (route: Route) => unknown,
) =>
  page.route("**/*", async (route) => {
    const args = actionArgs(route.request());
    if (args && match(args)) await handle(route);
    else await route.fallback();
  });

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isToken = (v: unknown) => typeof v === "string" && v.startsWith("ey");

export const isSignIn = ([input]: unknown[]) =>
  isObject(input) && "id" in input && "code" in input;
export const isPostFile = ([token, input]: unknown[]) =>
  isToken(token) && isObject(input) && "path" in input;

/** Loading the chats from the database, in whatever way the app does it. */
export const isLoad = (request: Request) =>
  /\/rest\/v1\//.test(request.url()) &&
  (request.method() === "GET" || /rpc\/chat_sync/.test(request.url()));
