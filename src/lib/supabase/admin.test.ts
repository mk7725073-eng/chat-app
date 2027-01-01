import { afterEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  env: { NEXT_PUBLIC_SUPABASE_URL: "https://db.example" },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("a request that never gets an answer fails soon, and is not repeated", async () => {
  vi.useFakeTimers();
  vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
  const silent = vi.fn(
    (_: unknown, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason),
        );
      }),
  );
  vi.stubGlobal("fetch", silent);
  const { adminClient } = await import("./admin");
  const answers = Promise.all([
    adminClient().rpc("start_session"),
    adminClient().from("profiles").select("id"),
    adminClient().storage.from("b").remove(["a"]),
  ]);
  await vi.advanceTimersByTimeAsync(10_000);
  for (const { error } of await answers) expect(error).toBeTruthy();
  expect(silent).toHaveBeenCalledTimes(3);
});
