import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Longer than an upload link lives (2 hours), so nothing still on its way is taken. */
const KEEP_MS = 3 * 3600_000;
/** Runs at every upload, so looking at the latest files is enough. */
const LOOK_AT = 100;

/** Removes the member's uploads to one chat that never became a message: cancelled or cut off. */
export async function removeLeftovers(
  admin: SupabaseClient,
  bucket: string,
  folder: string,
  now = Date.now(),
) {
  const files = admin.storage.from(bucket);
  const { data, error } = await files.list(folder, {
    limit: LOOK_AT,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (error) throw error;
  const old = data
    .filter((f) => f.created_at && now - Date.parse(f.created_at) > KEEP_MS)
    .map((f) => `${folder}/${f.name}`);
  if (!old.length) return;
  const posted = await admin
    .from("messages")
    .select("file_path")
    .in("file_path", old);
  // not knowing must never mean deleting
  if (posted.error) throw posted.error;
  const used = new Set(posted.data.map((m) => m.file_path));
  const unused = old.filter((path) => !used.has(path));
  if (!unused.length) return;
  const removed = await files.remove(unused);
  if (removed.error) throw removed.error;
}
