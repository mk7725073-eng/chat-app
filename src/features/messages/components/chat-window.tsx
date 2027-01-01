import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ChatAvatar,
  nameColor,
  nameOf,
  otherOf,
  titleOf,
} from "@/features/conversations/components/person";
import {
  dayLabel,
  hm,
  matches,
  previewText,
} from "@/features/conversations/format";
import { chatStore } from "@/features/conversations/services/chat-store";
import type { Chat, Message } from "@/features/conversations/types";
import { sfx } from "@/features/profile/sound";
import { cx } from "@/utils/cx";
import { fileProblem } from "../schemas/attachment";
import { deleteMessage, downloadFile } from "../services/file-service";
import { markRead, sendMessage } from "../services/message-service";
import { queueUploads, useUploads } from "../services/upload-queue";
import { AttachMenu } from "./attach-menu";
import { Attachment, UploadBubble } from "./attachment";
import { Highlight } from "./highlight";
import { MediaViewer } from "./media-viewer";
import { SendPreview } from "./send-preview";
import { VoiceRecorder } from "./voice-recorder";

const EMOJIS = "👍 🙏 😊 😂 ❤️ 🔥 ✅ 👌 🎉 😮 😢 🤝 💯 👏 ⏰ 📦".split(" ");

type ReadState = "Sent" | "Read" | "Read by all";

const messageButton =
  "h-[26px] w-[26px] rounded-full bg-white text-[13px] text-[#54656f] shadow pointer-coarse:h-8 pointer-coarse:w-8";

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
  const [tray, setTray] = useState<"emoji" | "attach" | null>(null);
  const [picked, setPicked] = useState<{ files: File[]; shrink: boolean }>();
  const [recording, setRecording] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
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
  const shown = q ? messages.filter((m) => matches(m, q)) : messages;
  const uploads = useUploads(chat.id);
  const total = messages.length + uploads.length;
  const viewed = messages.find((m) => m.id === viewing);
  const unread = chatStore.unreadIn(chat.id);

  // keep to the bottom when already there, or when a message arrives
  useLayoutEffect(() => {
    const el = box.current;
    if (el && (nearEnd.current || total !== count.current))
      el.scrollTop = el.scrollHeight;
    count.current = total;
  });
  // typing straight away on wide screens
  useEffect(() => {
    if (window.innerWidth > 700) input.current?.focus();
  }, []);
  // read receipts only while this chat is actually on screen
  useEffect(() => {
    if (!open || !unread) return;
    const read = () => {
      if (!document.hidden) markRead(chat.id).catch(() => {});
    };
    read();
    // messages that came while the page was in the background
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [open, unread, chat.id]);

  const send = async () => {
    const value = text.trim();
    if (!value) return;
    const replyTo = reply;
    setText("");
    setTray(null);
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

  /** Files go to the queue; the reply and the caption belong to the first one. */
  const sendFiles = (files: File[], shrink: boolean, caption = "") => {
    queueUploads(
      files.map((file, i) => ({
        chatId: chat.id,
        file,
        shrink,
        text: i ? "" : caption,
        replyTo: i ? null : (reply?.id ?? null),
      })),
    );
    setReply(null);
  };
  const pick = (files: File[], shrink: boolean) => {
    setTray(null);
    const problem = files.map(fileProblem).find(Boolean);
    if (problem) say(problem);
    const good = files.filter((f) => !fileProblem(f));
    if (good.length) setPicked({ files: good, shrink });
  };
  const download = (m: Message) =>
    downloadFile(m.id, m.file?.name ?? "file").catch(() =>
      say("Download nahi hua"),
    );
  /** The first tap asks, the second one deletes. */
  const remove = async (m: Message) => {
    if (deleting !== m.id) return setDeleting(m.id);
    setDeleting(null);
    setRemoving(m.id);
    try {
      await deleteMessage(m.id);
      if (reply?.id === m.id) setReply(null);
    } catch {
      say("Delete nahi hua");
    }
    setRemoving(null);
  };
  useEffect(() => {
    if (!deleting) return;
    const timer = setTimeout(() => setDeleting(null), 3000);
    return () => clearTimeout(timer);
  }, [deleting]);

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
                    "group relative max-w-[78%] animate-pop rounded-[10px] px-2.5 pt-1.5 pb-[3px] text-sm leading-snug whitespace-pre-wrap wrap-anywhere shadow-[0_1px_.5px_rgba(0,0,0,.12)]",
                    out
                      ? "self-end rounded-tr-sm bg-[#d9fdd3]"
                      : "self-start rounded-tl-sm bg-white max-[480px]:max-w-[84%]",
                    removing === m.id && "opacity-50",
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
                      {previewText(quoted).slice(0, 80)}
                    </div>
                  )}
                  {m.file && (
                    <Attachment
                      message={m}
                      file={m.file}
                      query={q}
                      onOpen={() => setViewing(m.id)}
                      onDownload={() => download(m)}
                    />
                  )}
                  {m.deleted ? (
                    <i className="text-muted">{previewText(m)}</i>
                  ) : (
                    <Highlight text={m.text} query={q} />
                  )}
                  <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-muted">
                    {hm(m.ts)}
                    {out && !m.deleted && (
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
                  {!m.deleted && (
                    <div
                      className={cx(
                        "absolute top-1/2 flex -translate-y-1/2 gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-55",
                        out ? "right-full mr-1.5" : "left-full ml-1.5",
                        deleting === m.id && "opacity-100!",
                      )}
                    >
                      {out && (
                        <button
                          type="button"
                          aria-label={
                            deleting === m.id
                              ? "Pakka? Sabke liye delete"
                              : "Delete for everyone"
                          }
                          onClick={() => remove(m)}
                          className={cx(
                            messageButton,
                            deleting === m.id &&
                              "w-auto bg-[#e0243f] px-2.5 pointer-coarse:w-auto text-xs font-semibold text-white",
                          )}
                        >
                          {deleting === m.id ? "Delete?" : "🗑"}
                        </button>
                      )}
                      {deleting !== m.id && (
                        <button
                          type="button"
                          aria-label="Reply"
                          onClick={() => {
                            setReply(m);
                            input.current?.focus();
                          }}
                          className={messageButton}
                        >
                          ↩
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {!q && uploads.map((u) => <UploadBubble key={u.key} upload={u} />)}
        {!shown.length && !uploads.length && (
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
              {previewText(reply)}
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
      {tray === "attach" && <AttachMenu onPick={pick} />}
      {tray === "emoji" && (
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
      {recording ? (
        <VoiceRecorder
          say={say}
          onClose={() => setRecording(false)}
          onSend={(file) => sendFiles([file], false)}
        />
      ) : (
        <div className="flex items-end gap-2 bg-[#f6f3ff] p-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
          <button
            type="button"
            aria-label="Emoji"
            aria-expanded={tray === "emoji"}
            onClick={() => setTray(tray === "emoji" ? null : "emoji")}
            className="h-11 px-0.5 text-[22px]"
          >
            😊
          </button>
          <button
            type="button"
            aria-label="Attach a file"
            aria-expanded={tray === "attach"}
            onClick={() => setTray(tray === "attach" ? null : "attach")}
            className="h-11 px-0.5 text-[22px]"
          >
            📎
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
            // 16px on phones, or iPhones zoom the page in
            className="max-h-[110px] min-w-0 flex-1 resize-none rounded-[22px] bg-white px-4 py-[11px] text-sm leading-snug outline-none max-[700px]:py-2.5 max-[700px]:text-base"
          />
          <button
            type="button"
            aria-label={text.trim() ? "Send" : "Record a voice message"}
            onClick={() => {
              if (text.trim()) return send();
              setTray(null);
              setRecording(true);
            }}
            className="h-11 w-11 shrink-0 rounded-full bg-gradient-to-br from-[#7b46ff] to-[#4b23b5] text-lg text-white"
          >
            {text.trim() ? "➤" : "🎤"}
          </button>
        </div>
      )}

      {picked && (
        <SendPreview
          files={picked.files}
          onChange={(files) =>
            setPicked(files.length ? { ...picked, files } : undefined)
          }
          onSend={(caption) => {
            setPicked(undefined);
            sendFiles(picked.files, picked.shrink, caption);
          }}
        />
      )}
      {viewed?.file && (
        <MediaViewer
          message={viewed}
          file={viewed.file}
          title={`${who(viewed.from)} · ${dayLabel(viewed.ts)}, ${hm(viewed.ts)}`}
          onClose={() => setViewing(null)}
          onDownload={() => download(viewed)}
        />
      )}
    </>
  );
}
