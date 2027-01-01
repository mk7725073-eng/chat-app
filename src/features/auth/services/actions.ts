"use server";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import {
  adminClient,
  isLive,
  issueToken,
  requireUser,
} from "@/lib/supabase/admin";
import { loginSchema, ownCode } from "../schemas/auth";

const COOKIE = "pk_s";
/** Sign in again after this. Closing the browser drops the cookie sooner. */
const SESSION_MS = 30 * 24 * 3600_000;

const hash = (value: string) =>
  createHash("sha256").update(value).digest("base64url");

async function callerIp() {
  // Vercel sets this header itself; elsewhere the per-account limit still holds
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0].trim() || "unknown";
}

/** The member's id if the code is right. The database counts wrong tries. */
async function checkCode(uname: string, code: string) {
  const { data, error } = await adminClient().rpc("check_code", {
    p_uname: uname,
    p_code: code,
    p_ip: await callerIp(),
  });
  if (error) {
    console.error("check_code failed:", error.message);
    throw new Error("Unavailable");
  }
  return data as string | null;
}

/** Signs in and starts the member's one session, ending any other. Null: wrong ID or code. */
export async function loginAction(input: { id: string; code: string }) {
  const { id, code } = loginSchema.parse(input);
  const sessionId = randomUUID();
  const secret = randomBytes(32).toString("base64url");
  // one transaction: a code reset cannot slip between the check and the session
  const { data, error } = await adminClient().rpc("start_session", {
    p_uname: id.toLowerCase(),
    p_code: code,
    p_ip: await callerIp(),
    p_session: sessionId,
    p_secret_hash: hash(secret),
    p_expires: new Date(Date.now() + SESSION_MS).toISOString(),
  });
  if (error) {
    // an outage must not look like a wrong code
    console.error("start_session failed:", error.message);
    throw new Error("Unavailable");
  }
  const userId = data as string | null;
  if (!userId) return null;
  // no maxAge: the browser drops it when it closes
  (await cookies()).set(COOKIE, secret, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  return { userId, sessionId, token: issueToken(userId, sessionId) };
}

/**
 * Heartbeat, and resume after a reload: a fresh token while the session is alive,
 * else null.
 */
export async function touchSessionAction(sessionId: string) {
  const secret = (await cookies()).get(COOKIE)?.value;
  const id = z.uuid().safeParse(sessionId);
  if (!secret || !id.success) return null;
  const admin = adminClient();
  const { data, error } = await admin
    .from("sessions")
    .select("user_id, expires_at")
    .eq("id", id.data)
    .eq("secret_hash", hash(secret))
    .maybeSingle();
  // an outage must not look like a sign-out
  if (error) throw new Error("Unavailable");
  if (!data || !isLive(data)) return null;
  const member = await admin
    .from("profiles")
    .select("active")
    .eq("id", data.user_id)
    .single();
  if (member.error) throw new Error("Unavailable");
  if (!member.data.active) return null;
  const userId = data.user_id as string;
  return { userId, sessionId: id.data, token: issueToken(userId, id.data) };
}

export async function logoutAction(sessionId: string) {
  const jar = await cookies();
  const secret = jar.get(COOKIE)?.value;
  const id = z.uuid().safeParse(sessionId);
  if (!secret || !id.success) return;
  const { data, error } = await adminClient()
    .from("sessions")
    .delete()
    .eq("id", id.data)
    .eq("secret_hash", hash(secret))
    .select("id");
  // the browser sends a sign-out that failed again
  if (error) throw new Error("Unavailable");
  // a newer sign-in in another tab keeps its cookie
  if (data?.length) jar.delete(COOKIE);
}

/** A member changes their own code; the current one is needed except the first time. */
export async function changeCodeAction(
  token: string,
  code: string,
  current: string,
): Promise<{ error?: string }> {
  const { admin, id, uname, mustChange } = await requireUser(token);
  const next = ownCode.parse(code);
  const failed = { error: "Save nahi hua. Dobara try karo." };
  // counted like a sign-in try, so it cannot be used to guess the code
  if (!mustChange && (await checkCode(uname, String(current))) !== id)
    return { error: "Purana code galat hai" };
  const same = await admin.rpc("code_matches", { p_user: id, p_code: next });
  if (same.error) return failed;
  if (same.data) return { error: "Naya code purane se alag rakho" };
  const saved = await admin.rpc("change_code", { p_user: id, p_code: next });
  if (!saved.error) return {};
  // it may be saved even so, if only the answer got lost
  const done = await admin.rpc("code_matches", { p_user: id, p_code: next });
  return done.data ? {} : failed;
}
