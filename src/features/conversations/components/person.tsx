import { cx } from "@/utils/cx";
import { chatStore } from "../services/chat-store";
import type { Chat, User } from "../types";

/* one colour per person or group: the avatar fill and the name in a group */
const PALETTE = [
  ["bg-[#6a35e0]", "text-[#6a35e0]"],
  ["bg-[#e0457b]", "text-[#e0457b]"],
  ["bg-[#0f9d78]", "text-[#0f9d78]"],
  ["bg-[#e08a1a]", "text-[#e08a1a]"],
  ["bg-[#1d6fb8]", "text-[#1d6fb8]"],
  ["bg-[#8b3fd1]", "text-[#8b3fd1]"],
  ["bg-[#c2410c]", "text-[#c2410c]"],
  ["bg-[#2a9d8f]", "text-[#2a9d8f]"],
];

const colorOf = (s: string) =>
  PALETTE[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTE.length];
export const nameColor = (id: string) => colorOf(id)[1];
export const nameOf = (id: string) => chatStore.user(id)?.name ?? "Unknown";
export const otherOf = (c: Chat) =>
  Object.keys(c.members).find((m) => m !== chatStore.myId()) ?? "";
export const titleOf = (c: Chat) =>
  c.type === "group" ? (c.name ?? "") : nameOf(otherOf(c));

export function ChatAvatar({
  chat,
  userId,
  small,
}: {
  chat?: Chat;
  userId?: string;
  small?: boolean;
}) {
  const group = chat?.type === "group";
  const id = group ? chat.id : (userId ?? (chat ? otherOf(chat) : ""));
  return (
    <span
      aria-hidden
      className={cx(
        "flex shrink-0 items-center justify-center rounded-full font-semibold text-white",
        small ? "h-9 w-9 text-sm" : "h-11 w-11 text-base",
        group && "text-xl",
        colorOf(id)[0],
      )}
    >
      {group ? (
        <span className="brightness-0 invert">👥</span>
      ) : (
        [...nameOf(id)][0]
      )}
    </span>
  );
}

export function PersonRow({
  user,
  children,
}: {
  user: User;
  children?: React.ReactNode;
}) {
  return (
    <>
      <ChatAvatar userId={user.id} small />
      <span className="min-w-0 flex-1 text-left">
        <b className="block truncate text-sm font-semibold">{user.name}</b>
        <small className="text-xs text-muted">
          @{user.uname}
          {user.role === "admin" ? " · Admin" : ""}
        </small>
      </span>
      {children}
    </>
  );
}
