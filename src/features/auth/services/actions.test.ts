import { beforeEach, expect, it, vi } from "vitest";

const rpc = vi.fn();
const setCookie = vi.fn();
const dropCookie = vi.fn();
const endSession = vi.fn();
const query = { delete: () => query, eq: () => query, select: endSession };
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: () => ({ value: "secret" }),
    set: setCookie,
    delete: dropCookie,
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  adminClient: () => ({ rpc, from: () => query }),
  issueToken: () => "token",
  requireUser: async () => ({
    admin: { rpc },
    id: "user-1",
    uname: "anna",
    mustChange: true,
  }),
}));

beforeEach(() => vi.clearAllMocks());

const input = { id: "Anna", code: "some-code" };

it("a wrong code is an answer, an outage is an error", async () => {
  const { loginAction } = await import("./actions");
  rpc.mockResolvedValue({ data: null, error: null });
  expect(await loginAction(input)).toBeNull();
  vi.spyOn(console, "error").mockImplementation(() => {});
  rpc.mockResolvedValue({ data: null, error: { message: "fetch failed" } });
  await expect(loginAction(input)).rejects.toThrow("Unavailable");
  expect(setCookie).not.toHaveBeenCalled();
});

it("the right code starts a session in an httpOnly cookie", async () => {
  const { loginAction } = await import("./actions");
  rpc.mockResolvedValue({ data: "user-1", error: null });
  expect(await loginAction(input)).toMatchObject({ userId: "user-1" });
  expect(rpc.mock.calls[0][1]).toMatchObject({ p_uname: "anna" });
  expect(setCookie.mock.calls[0][2]).toMatchObject({
    httpOnly: true,
    sameSite: "strict",
  });
});

it("a sign-out the database did not confirm is an error, so it is sent again", async () => {
  const { logoutAction } = await import("./actions");
  const session = "3f0c9a52-6a5e-4d0e-9a56-0c6a1f0e7d11";
  endSession.mockResolvedValue({ data: null, error: { message: "timeout" } });
  await expect(logoutAction(session)).rejects.toThrow("Unavailable");
  expect(dropCookie).not.toHaveBeenCalled();
  endSession.mockResolvedValue({ data: [{ id: session }], error: null });
  await logoutAction(session);
  expect(dropCookie).toHaveBeenCalledOnce();
});

it("a code change whose answer got lost is checked before it is called failed", async () => {
  const { changeCodeAction } = await import("./actions");
  const change = (arrived: boolean) => {
    let saved = false;
    rpc.mockImplementation(async (name: string) => {
      if (name === "code_matches") return { data: saved, error: null };
      saved = arrived;
      return { data: null, error: { code: "", message: "AbortError" } };
    });
    return changeCodeAction("token", "my-new-code", "");
  };
  expect(await change(true)).toEqual({});
  expect((await change(false)).error).toContain("Save nahi hua");
});
