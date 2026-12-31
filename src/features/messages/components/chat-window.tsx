import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ChatAvatar,
  nameColor,
  nameOf,
  otherOf,
  titleOf,
} from "@/features/conversations/components/person";
import { dayLabel, hm } from "@/features/conversations/format";
import { chatStore } from "@/features/conversations/services/chat-store";
import type { Chat, Message } from "@/features/conversations/types";
import { sfx } from "@/features/profile/sound";
import { cx } from "@/utils/cx";
import { markRead, sendMessage } from "../services/message-service";
import { Highlight } from "./highlight";

const EMOJIS = "👍 🙏 😊 😂 ❤️ 🔥 ✅ 👌 🎉 😮 😢 🤝 💯 👏 ⏰ 📦".split(" ");

type ReadState = "Sent" | "Read" | "Read by all";

export function ChatWindow({
  chat,
  open,
  say,
  onBack,
  onInfo,
}: {
  chat: Chat;
  open: boolean;
  say: (message: string) => void;
  onBack: () => void;
  onInfo: () => void;
}) {
  const [text, setText] = useState("");
  const [reply, setReply] = useState<Message | null>(null);
  const [emoji, setEmoji] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const nearEnd = useRef(true);
  const count = useRef(0);
  const input = useRef<HTMLTextAreaElement>(null);

  const myId = chatStore.myId();
  const messages = chatStore.messages(chat.id);
  const others = Object.entries(chat.members).filter(([id]) => id !== myId);
  const q = searching ? query.trim().toLowerCase() : "";
  const shown = q
    ? messages.filter((m) => m.text.toLowerCase().includes(q))
    : messages;
  const unread = chatStore.unreadIn(chat.id);

  // keep to the bottom when already there, or when a message arrives
  useLayoutEffect(() => {
    const el = box.current;
    if (el && (nearEnd.current || messages.length !== count.current))
      el.scrollTop = el.scrollHeight;
    count.current = messages.length;
  });
  // typing straight away on wide screens
  useEffect(() => {
    if (window.innerWidth > 700) input.current?.focus();
  }, []);
  // read receipts only while this chat is actually on screen
  useEffect(() => {
    if (open && unread && !document.hidden) markRead(chat.id).catch(() => {});
  }, [open, unread, chat.id]);

  const send = async () => {
    const value = text.trim();
    if (!value) return;
    const replyTo = reply;
    setText("");
    setEmoji(false);
    setReply(null);
    if (input.current) input.current.style.height = "auto";
    try {
      await sendMessage(chat.id, value, replyTo?.id);
      sfx("tap");
    } catch {
      say("Message nahi gaya");
      setText(value);
      setReply(replyTo);
    }
  };

  const who = (id: string | null) => (id === myId ? "You" : nameOf(id ?? ""));
  const readState = (m: Message): ReadState => {
    const readers = others.filter(([, readAt]) => readAt >= m.ts).length;
    return !readers
      ? "Sent"
      : readers === others.length
        ? "Read by all"
        : "Read";
  };
  const subtitle =
    chat.type === "group"
      ? Object.keys(chat.members)
          .map((id) => (id === myId ? "You" : nameOf(id).split(" ")[0]))
          .join(", ")
      : `@${chatStore.user(otherOf(chat))?.uname ?? ""}`;

  return (
    <>
      <div className="flex items-center gap-3 border-b border-[#e6defc] bg-[#f6f3ff] px-3.5 py-2.5">
        <button
          type="button"
          aria-label="Back to chats"
          onClick={onBack}
          className="hidden px-1 text-[22px] text-night-2 max-[700px]:block"
        >
          ←
        </button>
        <ChatAvatar chat={chat} />
        <button
          type="button"
          disabled={chat.type !== "group"}
          onClick={onInfo}
          className="min-w-0 flex-1 text-left enabled:cursor-pointer disabled:cursor-default"
        >
          <span className="block truncate text-[14.5px] font-semibold">
            {titleOf(chat)}
          </span>
          <small className="block truncate text-xs text-muted">
            {subtitle}
          </small>
        </button>
        <button
          type="button"
          aria-label="Search in chat"
          aria-pressed={searching}
          onClick={() => {
            setSearching(!searching);
            setQuery("");
          }}
          className="rounded-full p-1.5 text-[17px] hover:bg-[#ece6ff]"
        >
          🔍
        </button>
      </div>
      {searching && (
        <div className="border-b border-[#e6defc] bg-[#f6f3ff] px-2.5 py-2">
          <input
            // biome-ignore lint/a11y/noAutofocus: opened by the search button
            autoFocus
            aria-label="Search in this chat"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Is chat mein dhundo..."
            className="w-full rounded-[10px] bg-white px-3 py-2 text-sm outline-none"
          />
        </div>
      )}

      <div
        ref={box}
        data-testid="messages"
        onScroll={(e) => {
          const el = e.currentTarget;
          nearEnd.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex flex-1 flex-col gap-1 overflow-y-auto p-4"
      >
        {shown.map((m, i) => {
          const prev = shown[i - 1];
          const newDay =
            !prev ||
            new Date(prev.ts).toDateString() !== new Date(m.ts).toDateString();
          const out = m.from === myId;
          const state = readState(m);
          const quoted = m.reply
            ? messages.find((x) => x.id === m.reply)
            : undefined;
          return (
            <div key={m.id} className="contents">
              {newDay && (
                <div className="my-2 text-center">
                  <span className="rounded-lg bg-white px-2.5 py-[3px] text-[11.5px] text-[#54656f] shadow-sm">
                    {dayLabel(m.ts)}
                  </span>
                </div>
              )}
              {m.from === null ? (
                <p className="my-1 max-w-[90%] self-center rounded-lg bg-[#fff6d6] px-2.5 py-1 text-center text-xs text-[#6b5a1a]">
                  {m.text}
                </p>
              ) : (
                <div
                  data-msg={out ? "out" : "in"}
                  className={cx(
                    "group relative max-w-[78%] animate-pop rounded-[10px] px-2.5 pt-1.5 pb-[3px] text-sm leading-snug whitespace-pre-wrap wrap-anywhere shadow-[0_1px_.5px_rgba(0,0,0,.12)] max-[480px]:max-w-[84%]",
                    out
                      ? "self-end rounded-tr-sm bg-[#d9fdd3]"
                      : "self-start rounded-tl-sm bg-white",
                  )}
                >
                  {!out && chat.type === "group" && (
                    <div
                      className={cx(
                        "mb-px text-xs font-semibold",
                        nameColor(m.from),
                      )}
                    >
                      {nameOf(m.from)}
                    </div>
                  )}
                  {quoted && (
                    <div className="mt-0.5 mb-1 max-h-[58px] overflow-hidden rounded-md border-l-[3px] border-royal bg-black/5 px-2 py-1 text-xs text-[#54656f]">
                      <b className="block text-[11.5px] text-royal">
                        {who(quoted.from)}
                      </b>
                      {quoted.text.slice(0, 80)}
                    </div>
                  )}
                  <Highlight text={m.text} query={q} />
                  <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-muted">
                    {hm(m.ts)}
                    {out && (
                      <span
                        role="img"
                        aria-label={state}
                        className={cx(
                          "text-[11px] tracking-[-2px]",
                          state === "Read by all"
                            ? "text-[#34b7f1]"
                            : "text-[#8696a0]",
                        )}
                      >
                        {state === "Sent" ? "✓" : "✓✓"}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Reply"
                    onClick={() => {
                      setReply(m);
                      input.current?.focus();
                    }}
                    className={cx(
                      "absolute top-1/2 h-[26px] w-[26px] -translate-y-1/2 rounded-full bg-white text-[13px] text-[#54656f] opacity-0 shadow transition-opacity focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-55",
                      out ? "-left-8" : "-right-8",
                    )}
                  >
                    ↩
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {!shown.length && (
          <p className="self-center text-xs text-muted">
            {q ? "Is chat mein yeh nahi mila" : "Pehla message bhejo 👋"}
          </p>
        )}
      </div>

      {reply && (
        <div className="flex items-center gap-2 border-t border-[#e6defc] bg-[#f6f3ff] px-3 py-2">
          <div className="min-w-0 flex-1 border-l-[3px] border-royal pl-2">
            <b className="block text-xs text-royal">{who(reply.from)}</b>
            <span className="block truncate text-[12.5px] text-[#54656f]">
              {reply.text}
            </span>
          </div>
          <button
            type="button"
            aria-label="Cancel reply"
            onClick={() => setReply(null)}
            className="text-base text-[#54656f]"
          >
            ✕
          </button>
        </div>
      )}
      {emoji && (
        <div className="flex flex-wrap gap-0.5 border-t border-[#e6defc] bg-[#f6f3ff] px-2.5 py-1.5">
          {EMOJIS.map((e) => (
            <button
              type="button"
              key={e}
              onClick={() => {
                setText((t) => t + e);
                input.current?.focus();
              }}
              className="rounded-lg p-1 text-[22px] hover:bg-[#ece6ff]"
            >
              {e}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-end gap-2 bg-[#f6f3ff] p-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
        <button
          type="button"
          aria-label="Emoji"
          aria-expanded={emoji}
          onClick={() => setEmoji(!emoji)}
          className="h-11 px-0.5 text-[22px]"
        >
          😊
        </button>
        <textarea
          ref={input}
          rows={1}
          aria-label="Message"
          placeholder="Type a message"
          maxLength={4000}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${Math.min(e.target.scrollHeight, 110)}px`;
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send();
            }
          }}
          className="max-h-[110px] min-w-0 flex-1 resize-none rounded-[22px] bg-white px-4 py-[11px] text-sm leading-snug outline-none"
        />
        <button
          type="button"
          aria-label="Send"
          onClick={send}
          className="h-11 w-11 shrink-0 rounded-full bg-gradient-to-br from-[#7b46ff] to-[#4b23b5] text-lg text-white"
        >
          ➤
        </button>
      </div>
    </>
  );
}
