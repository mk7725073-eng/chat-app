import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ChatAvatar,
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
import { fileProblem } from "../schemas/attachment";
import { setDraft } from "../services/drafts";
import { deleteMessage, downloadFile } from "../services/file-service";
import { markRead, sendMessage } from "../services/message-service";
import { queueUploads, useUploads } from "../services/upload-queue";
import { UploadBubble } from "./attachment";
import { Composer } from "./composer";
import { MediaViewer } from "./media-viewer";
import {
  type MessageActions,
  MessageBubble,
  type ReadState,
} from "./message-bubble";
import { SendPreview } from "./send-preview";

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
  const [reply, setReply] = useState<Message | null>(null);
  const [picked, setPicked] = useState<{ files: File[]; shrink: boolean }>();
  const [viewing, setViewing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);

  const myId = chatStore.myId();
  const messages = chatStore.messages(chat.id);
  const others = Object.entries(chat.members).filter(
    // a disabled member will never read anything again
    ([id]) => id !== myId && chatStore.user(id)?.active !== false,
  );
  const q = searching ? query.trim().toLowerCase() : "";
  const shown = q ? messages.filter((m) => matches(m, q)) : messages;
  const byId = useMemo(
    () => new Map(messages.map((m) => [m.id, m])),
    [messages],
  );
  const uploads = useUploads(chat.id);
  const viewed = viewing ? byId.get(viewing) : undefined;
  const unread = chatStore.unreadIn(chat.id);
  const older = chatStore.hasOlder(chat.id);
  const scroll = useScrollPosition(messages, myId);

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

  const send = async (text: string) => {
    const replyTo = reply;
    setReply(null);
    scroll.toEnd();
    try {
      await sendMessage(chat.id, text, replyTo?.id);
      sfx("tap");
    } catch {
      // somebody else may have signed in on this page since
      if (chatStore.myId() !== myId) return;
      say("Message nahi gaya");
      // back into the box, before anything typed since
      setDraft(chat.id, (now) => (now.trim() ? `${text}\n${now}` : text));
      setReply((now) => now ?? replyTo);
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
    scroll.toEnd();
  };
  const pick = (files: File[], shrink: boolean) => {
    const problem = files.map(fileProblem).find(Boolean);
    if (problem) say(problem);
    const good = files.filter((f) => !fileProblem(f));
    if (good.length) setPicked({ files: good, shrink });
  };
  const loadOlder = async () => {
    if (loading) return;
    setLoading(true);
    await chatStore
      .loadOlder(chat.id)
      .catch(() => say("Purane messages nahi aaye"));
    setLoading(false);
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
      setReply((now) => (now?.id === m.id ? null : now));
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

  // the bubbles get one object that never changes and calls the latest functions
  const latest = useRef({ download, remove });
  latest.current = { download, remove };
  const [actions] = useState<MessageActions>(() => ({
    onOpen: (m) => setViewing(m.id),
    onReply: setReply,
    onDownload: (m) => latest.current.download(m),
    onDelete: (m) => latest.current.remove(m),
  }));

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

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scroll.box}
          data-testid="messages"
          onScroll={(e) => {
            scroll.onScroll();
            if (older && e.currentTarget.scrollTop < 200) loadOlder();
          }}
          // our own scroll keeping; the browser's would count twice
          className="flex flex-1 flex-col gap-1 overflow-y-auto p-4 [overflow-anchor:none]"
        >
          {older && (
            <button
              type="button"
              disabled={loading}
              onClick={loadOlder}
              className="min-h-8 self-center rounded-lg bg-white px-3 text-xs text-royal shadow-sm"
            >
              {loading ? "Aa rahe hain..." : "↑ Purane messages"}
            </button>
          )}
          {shown.map((m, i) => {
            const prev = shown[i - 1];
            const newDay =
              !prev ||
              new Date(prev.ts).toDateString() !==
                new Date(m.ts).toDateString();
            const out = m.from === myId;
            const quoted = m.reply ? byId.get(m.reply) : undefined;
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
                  <MessageBubble
                    message={m}
                    out={out}
                    sender={!out && chat.type === "group" ? m.from : null}
                    senderName={nameOf(m.from)}
                    state={out && !m.deleted ? readState(m) : null}
                    quoted={quoted}
                    quotedName={quoted ? who(quoted.from) : ""}
                    query={q}
                    deleting={deleting === m.id}
                    removing={removing === m.id}
                    actions={actions}
                  />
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
        {scroll.missed && !q && (
          <button
            type="button"
            onClick={scroll.toEnd}
            className="absolute bottom-3 left-1/2 min-h-9 -translate-x-1/2 animate-pop rounded-full bg-royal px-4 text-xs font-semibold text-white shadow-lg"
          >
            ↓ Naya message
          </button>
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
      <Composer
        chatId={chat.id}
        replyingTo={reply?.id}
        say={say}
        onSend={send}
        onPick={pick}
        onVoice={(file) => sendFiles([file], false)}
      />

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

/**
 * Stays at the newest message when already there, and keeps the place of someone
 * reading older ones, whether messages arrive below or are loaded above.
 */
function useScrollPosition(messages: Message[], myId: string | null) {
  const box = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const seen = useRef({ first: "", last: "", end: 0 });
  /** something new came in below while reading further up */
  const [missed, setMissed] = useState(false);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const before = seen.current;
    const first = messages[0]?.id ?? "";
    const last = messages.at(-1);
    const end = el.scrollHeight - el.clientHeight;
    if (atEnd.current) {
      // not on every drawing: it would pull back a finger that starts to scroll
      if (end !== before.end) el.scrollTop = end;
    } else if (first !== before.first) {
      el.scrollTop += end - before.end;
    } else if (last && last.id !== before.last && last.from !== myId) {
      setMissed(true);
    }
    seen.current = { first, last: last?.id ?? "", end };
  });

  return {
    box,
    missed,
    onScroll: () => {
      const el = box.current;
      if (!el) return;
      atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      if (atEnd.current) setMissed(false);
    },
    toEnd: () => {
      atEnd.current = true;
      setMissed(false);
      if (box.current) box.current.scrollTop = box.current.scrollHeight;
    },
  };
}
