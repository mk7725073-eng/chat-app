import { chatStore } from "@/features/conversations/services/chat-store";
import { type Session, session, setSession } from "@/lib/supabase/client";
import {
  changeCodeAction,
  loginAction,
  logoutAction,
  touchSessionAction,
} from "./actions";

/* The session id of this tab. It survives a reload, not a closed tab. */
const MARK = "pk_tab";

/* Only a reload may resume, by the member or by a browser that dropped the tab
   from memory in the background. A reopened or restored tab brings sessionStorage
   back with it too, so the mark is dropped on any other kind of load. */
const [load] = performance.getEntriesByType("navigation") as [
  PerformanceNavigationTiming?,
];
if (
  load?.type !== "reload" &&
  !(document as { wasDiscarded?: boolean }).wasDiscarded
)
  sessionStorage.removeItem(MARK);

// bumped by every lock, so a request that finishes late cannot reopen the chat
let locks = 0;

export class Locked extends Error {}
/** The server said no; any other error means it could not be asked. */
export class Refused extends Error {}

/** Ends the server session too, when there is one. */
async function end(sessionId: string | undefined) {
  if (!sessionId) return;
  if (sessionStorage.getItem(MARK) === sessionId)
    sessionStorage.removeItem(MARK);
  // sessions have no idle time-out, so a sign-out that got lost is sent again
  await logoutAction(sessionId).catch(() => {
    setTimeout(end, 10_000, sessionId);
  });
}

/** Ends a session that was given up while it was still opening; a newer one stays. */
async function stopIfLocked(since: number, sessionId: string) {
  if (since === locks) return;
  await end(sessionId);
  throw new Locked();
}

/** Clears private data at once; the sign-out request can finish later. */
async function close() {
  const old = session();
  chatStore.stop();
  // the page lives on, and this list would still name the files that were open
  performance.clearResourceTimings();
  await setSession(null);
  await end(old?.sessionId);
}

/** Loads the private data for a session the server has just vouched for. */
async function open(found: Session, since: number) {
  await stopIfLocked(since, found.sessionId);
  sessionStorage.setItem(MARK, found.sessionId);
  await setSession(found);
  await stopIfLocked(since, found.sessionId);
  try {
    await chatStore.start();
  } catch (e) {
    await stopIfLocked(since, found.sessionId);
    await close();
    throw e;
  }
  await stopIfLocked(since, found.sessionId);
  const me = chatStore.me();
  if (!me?.active) {
    await close();
    throw new Refused();
  }
  return me;
}

export async function login(id: string, code: string) {
  const since = locks;
  try {
    const found = await loginAction({ id, code });
    if (!found) throw new Refused();
    return await open(found, since);
  } catch (e) {
    // how a cancelled try ended must not show up in the next one
    throw since === locks ? e : new Locked();
  }
}

/** After a reload: the signed-in member again, or null when a code is needed. */
export async function resume() {
  const mark = sessionStorage.getItem(MARK);
  if (!mark) return null;
  const since = locks;
  const found = await touchSessionAction(mark);
  if (since !== locks) {
    await end(mark);
    throw new Locked();
  }
  if (!found) {
    sessionStorage.removeItem(MARK);
    return null;
  }
  return open(found, since);
}

/**
 * Renews the token and, if it dropped, the live channel. `cameBack`: the page was
 * out of sight, so changes may have been missed. False when the server has ended
 * the session.
 */
export async function heartbeat(cameBack: boolean) {
  const now = session();
  if (!now) return true;
  const found = await touchSessionAction(now.sessionId);
  // signed out or in again while the request was on its way
  if (session()?.sessionId !== now.sessionId) return true;
  if (!found) return false;
  await setSession(found);
  chatStore.reconnect();
  if (cameBack) chatStore.catchUp();
  return true;
}

/** Signs out, and gives up a sign-in that is still on its way. */
export function logout() {
  locks++;
  return close();
}

export async function changeCode(code: string, current: string) {
  const since = locks;
  const now = session();
  if (!now) throw new Error("Not signed in");
  // a thrown error carries no detail worth showing
  const { error } = await changeCodeAction(now.token, code, current).catch(
    () => ({ error: "Save nahi hua. Dobara try karo." }),
  );
  await stopIfLocked(since, now.sessionId);
  if (error) throw new Error(error);
  await chatStore.refresh().catch(chatStore.catchUp);
}
