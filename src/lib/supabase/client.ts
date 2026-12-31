import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

export interface Session {
  token: string;
  userId: string;
  sessionId: string;
}

let client: SupabaseClient | null = null;
/* The token stays in memory; the session itself is an httpOnly cookie. */
let current: Session | null = null;

export function supabase() {
  client ??= createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { accessToken: async () => current?.token ?? null },
  );
  return client;
}

export const session = () => current;

/** Signs queries and the live channel with this session, or with none. */
export async function setSession(next: Session | null) {
  current = next;
  await supabase().realtime.setAuth();
}
