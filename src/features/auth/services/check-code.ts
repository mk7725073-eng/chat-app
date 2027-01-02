/* Server only, and not itself an action: a browser must not be able to call it. */
import { headers } from "next/headers";
import { adminClient } from "@/lib/supabase/admin";

export async function callerIp() {
  // Vercel sets this header itself; elsewhere the per-account limit still holds
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0].trim() || "unknown";
}

/** The member's id if the code is right. The database counts wrong tries. */
export async function checkCode(uname: string, code: string) {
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
