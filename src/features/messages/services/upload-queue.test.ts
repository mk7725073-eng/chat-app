import { beforeEach, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  uploadFile: vi.fn(),
  postFile: vi.fn(),
  lock: () => {},
  signedIn: true,
}));
vi.mock("./file-service", () => ({
  UploadError: class extends Error {},
  uploadFile: server.uploadFile,
  postFile: server.postFile,
}));
vi.mock("@/features/profile/sound", () => ({ sfx() {} }));
vi.mock("@/features/conversations/services/chat-store", () => ({
  chatStore: {
    myId: () => (server.signedIn ? "me" : null),
    subscribe(listener: () => void) {
      server.lock = listener;
    },
  },
}));
// the hook is only React's view of the list; here it is read directly
vi.mock("react", () => ({
  useSyncExternalStore: (_: unknown, read: () => unknown) => read(),
}));

const { useUploads: uploads, ...queue } = await import("./upload-queue");
const CHAT = "c";
const item = (name: string) => ({
  chatId: CHAT,
  file: new File(["x"], name),
  text: "",
  replyTo: null,
  shrink: false,
});
const settle = () => new Promise((r) => setTimeout(r));

beforeEach(() => {
  server.signedIn = false;
  server.lock();
  server.signedIn = true;
  vi.resetAllMocks();
  server.uploadFile.mockResolvedValue({ path: "p", name: "n" });
  server.postFile.mockResolvedValue(true);
});

it("sends one after another, in order", async () => {
  queue.queueUploads([item("a"), item("b")]);
  expect(server.uploadFile).toHaveBeenCalledTimes(1);
  await settle();
  expect(server.uploadFile.mock.calls.map(([u]) => u.file.name)).toEqual([
    "a",
    "b",
  ]);
  expect(uploads(CHAT)).toEqual([]);
});

it("after a failed post, another try does not upload the file again", async () => {
  server.postFile.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  queue.queueUploads([item("a")]);
  await settle();
  expect(uploads(CHAT)[0].error).toBe("Nahi gaya");
  queue.retryUpload(uploads(CHAT)[0].key);
  await settle();
  expect(server.uploadFile).toHaveBeenCalledTimes(1);
  expect(server.postFile).toHaveBeenCalledTimes(2);
  expect(uploads(CHAT)).toEqual([]);
});

it("uploads again when the stored file is gone", async () => {
  server.postFile.mockResolvedValueOnce(false);
  queue.queueUploads([item("a")]);
  await settle();
  queue.retryUpload(uploads(CHAT)[0].key);
  await settle();
  expect(server.uploadFile).toHaveBeenCalledTimes(2);
  expect(uploads(CHAT)).toEqual([]);
});

it("posts nothing that was cancelled or cut off by the lock", async () => {
  for (const stop of [
    () => queue.cancelUpload(uploads(CHAT)[0].key),
    () => {
      server.signedIn = false;
      server.lock();
      server.signedIn = true;
    },
  ]) {
    let arrive = (_: unknown) => {};
    server.uploadFile.mockReturnValueOnce(
      new Promise((done) => {
        arrive = done;
      }),
    );
    queue.queueUploads([item("a")]);
    stop();
    arrive({ path: "p", name: "n" });
    await settle();
    expect(uploads(CHAT)).toEqual([]);
  }
  expect(server.postFile).not.toHaveBeenCalled();
});

it("a failed file does not hold up the next one", async () => {
  server.uploadFile.mockRejectedValueOnce(new Error("no"));
  queue.queueUploads([item("a"), item("b")]);
  await settle();
  expect(uploads(CHAT).map((u) => u.file.name)).toEqual(["a"]);
  expect(server.postFile).toHaveBeenCalledTimes(1);
});
