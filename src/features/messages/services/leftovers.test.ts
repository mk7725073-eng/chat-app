import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";
import { removeLeftovers } from "./leftovers";

vi.mock("server-only", () => ({}));

const HOUR = 3600_000;
const now = Date.parse("2027-01-01T12:00:00Z");

function fake(
  files: [name: string, hoursOld: number][],
  posted: string[],
  error: Error | null = null,
) {
  const removed: string[] = [];
  const admin = {
    storage: {
      from: () => ({
        list: async () => ({
          data: files.map(([name, hours]) => ({
            name,
            created_at: new Date(now - hours * HOUR).toISOString(),
          })),
          error: null,
        }),
        remove: async (paths: string[]) => {
          removed.push(...paths);
          return { error: null };
        },
      }),
    },
    from: () => ({
      select: () => ({
        in: async (_: string, paths: string[]) => ({
          data: paths
            .filter((p) => posted.includes(p))
            .map((file_path) => ({ file_path })),
          error,
        }),
      }),
    }),
  };
  return { admin: admin as unknown as SupabaseClient, removed };
}

it("removes only old files that no message uses", async () => {
  const { admin, removed } = fake(
    [
      ["fresh", 1],
      ["posted", 50],
      ["left", 4],
    ],
    ["c/u/posted"],
  );
  await removeLeftovers(admin, "b", "c/u", now);
  expect(removed).toEqual(["c/u/left"]);
});

it("removes nothing when the messages cannot be checked", async () => {
  const { admin, removed } = fake([["left", 4]], [], new Error("down"));
  await expect(removeLeftovers(admin, "b", "c/u", now)).rejects.toThrow("down");
  expect(removed).toEqual([]);
});
