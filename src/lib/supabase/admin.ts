import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { type SigningKey, signToken, verifyToken } from "@/lib/jwt";

// short lived: the browser renews it while the session is alive
const TOKEN_SECONDS = 5 * 60;
/** A session nobody has touched for this long is over (also in is_active()). */
export const SESSION_IDLE_MS = 6 * 60_000;

export const isLive = (s: { last_seen: string; expires_at: string }) =>
  Date.parse(s.expires_at) > Date.now() &&
  Date.now() - Date.parse(s.last_seen) < SESSION_IDLE_MS;

function signingKey(): SigningKey {
  const key = process.env.SUPABASE_JWT_PRIVATE_KEY;
  if (!key) throw new Error("SUPABASE_JWT_PRIVATE_KEY is not set");
  return JSON.parse(key);
}

export const issueToken = (userId: string, sessionId: string) =>
  signToken(signingKey(), userId, sessionId, TOKEN_SECONDS);

/** Secret-key client. Server actions only; it bypasses RLS. */
export function adminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Resolves a caller's token to their active profile and live session, or throws. */
export async function requireUser(token: string, role?: "admin") {
  const claims = verifyToken(signingKey(), token);
  if (!claims) throw new Error("Not allowed");
  const admin = adminClient();
  const [profile, session] = await Promise.all([
    admin
      .from("profiles")
      .select("uname, role, active, must_change")
      .eq("id", claims.sub)
      .single(),
    admin
      .from("sessions")
      .select("last_seen, expires_at")
      .eq("user_id", claims.sub)
      .eq("id", claims.sid)
      .maybeSingle(),
  ]);
  const me = profile.data;
  if (
    !me?.active ||
    !session.data ||
    !isLive(session.data) ||
    (role && me.role !== role)
  )
    throw new Error("Not allowed");
  return {
    admin,
    id: claims.sub,
    uname: me.uname as string,
    mustChange: me.must_change as boolean,
  };
}
