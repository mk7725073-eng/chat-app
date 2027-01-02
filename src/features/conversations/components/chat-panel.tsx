import { useState } from "react";
import { DataSheet } from "@/features/backup/components/data-sheet";
import { ChatWindow } from "@/features/messages/components/chat-window";
import { markRead } from "@/features/messages/services/message-service";
import { useFiveTaps } from "@/lib/use-five-taps";
import { cx } from "@/utils/cx";
import { formatTime, matches, previewText } from "../format";
import { chatStore, useChatState } from "../services/chat-store";
import {
  addMembers,
  createGroup,
  openDm,
} from "../services/conversation-service";
import { ChatAvatar, nameOf, titleOf } from "./person";
import { GroupInfoSheet, NewChatSheet, NewGroupSheet } from "./sheets";
import { TeamSheet } from "./team-sheet";

type Filter = "all" | "unread" | "dm" | "group";
type Sheet = "new" | "group" | "team" | "data" | "info";

const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["unread", "Unread"],
  ["dm", "Personal"],
  ["group", "Groups"],
];

const headButton =
  "h-[34px] w-[34px] rounded-full bg-gold/15 text-[15px] text-[#fff3c9] hover:bg-gold/30 max-[480px]:h-8 max-[480px]:w-8 max-[480px]:text-sm";
const headBar = "bg-gradient-to-br from-[#2a1470] to-[#5228c4]";

export function ChatPanel({
  open,
  blur,
  say,
  onLock,
  onChangeCode,
}: {
  open: boolean;
  blur: boolean;
  say: (message: string) => void;
  onLock: () => void;
  onChangeCode: () => void;
}) {
  useChatState();
  const [current, setCurrent] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [resetting, setResetting] = useState(false);
  /** Backup, import and reset are in the team list only after 5 taps on its title. */
  const [dataShown, setDataShown] = useState(false);
  const titleTap = useFiveTaps(() => setDataShown(!dataShown));
  const me = chatStore.me();
  if (!me) return null;

  const openChat = (id: string) => {
    setCurrent(id);
    setSheet(null);
    markRead(id).catch(() => {});
  };
  const guard = (run: Promise<unknown>) => run.catch(() => say("Nahi ho paya"));

  const mine = chatStore.chats();
  const chat = mine.find((c) => c.id === current);
  const total = mine.reduce((n, c) => n + chatStore.unreadIn(c.id), 0);
  const q = query.trim().toLowerCase();
  const rows = mine
    .map((c) => ({
      c,
      last: chatStore.messages(c.id).at(-1),
      unread: chatStore.unreadIn(c.id),
      hit: false,
    }))
    .sort((a, b) => (b.last?.ts ?? b.c.created) - (a.last?.ts ?? a.c.created))
    .filter(({ c, unread }) =>
      filter === "unread" ? unread > 0 : filter === "all" || c.type === filter,
    )
    .flatMap((row) => {
      if (!q || titleOf(row.c).toLowerCase().includes(q)) return [row];
      const found = chatStore.messages(row.c.id).findLast((m) => matches(m, q));
      return found ? [{ ...row, last: found, hit: true }] : [];
    });

  const sheetTitle = {
    new: "Nayi chat",
    group: "Naya group",
    team: "Team members",
    data: "Backup, import aur reset",
    info: chat?.name ?? "",
  };

  return (
    <section
      aria-label="Panel"
      inert={!open}
      className={cx(
        "fixed top-[calc(max(14px,env(safe-area-inset-top))+58px)] inset-x-0 z-[65] mx-auto flex h-[min(680px,calc(100dvh-80px))] w-[min(1000px,calc(100vw-28px))] origin-top overflow-hidden rounded-[18px] border border-gold/50 bg-white text-ink shadow-[0_30px_70px_rgba(0,0,0,.5)] transition-all duration-300 [color-scheme:light] max-[480px]:h-[calc(100dvh-80px)] max-[480px]:w-[calc(100vw-16px)] max-[480px]:rounded-2xl",
        open
          ? "pointer-events-auto opacity-100"
          : "pointer-events-none -translate-y-4 scale-[.97] opacity-0",
        blur && "blur-[14px]",
      )}
    >
      <div
        className={cx(
          "flex w-[340px] min-w-0 flex-col border-r border-[#e9edef] max-[700px]:w-full",
          chat && "max-[700px]:hidden",
        )}
      >
        <div
          className={cx(
            headBar,
            "flex items-center gap-2.5 py-2.5 pr-2.5 pl-3.5 max-[480px]:py-2 max-[480px]:pr-2 max-[480px]:pl-3",
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <ChatAvatar userId={me.id} small />
            <div className="min-w-0">
              <b className="block truncate text-[15px] font-semibold text-white">
                {me.name}
              </b>
              <small className="block truncate text-[11px] text-[#f3dfb0] opacity-85 max-[480px]:hidden">
                @{me.uname}
                {me.role === "admin" ? " · Admin" : ""}
              </small>
            </div>
          </div>
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              aria-label="New chat"
              title="New chat"
              className={headButton}
              onClick={() => setSheet("new")}
            >
              ✚
            </button>
            {me.role === "admin" && (
              <button
                type="button"
                aria-label="Team"
                title="Team"
                className={headButton}
                onClick={() => setSheet("team")}
              >
                <span className="brightness-0 invert">👥</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Change code"
              title="Code"
              className={headButton}
              onClick={onChangeCode}
            >
              ⚙
            </button>
            <button
              type="button"
              aria-label="Lock"
              title="Lock"
              className={headButton}
              onClick={onLock}
            >
              🔒
            </button>
          </div>
        </div>
        <div className="border-b border-[#e9edef] px-2.5 py-2">
          <input
            aria-label="Search chats"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats ya messages..."
            className="w-full rounded-[10px] bg-[#f0f2f5] px-3 py-[9px] text-sm outline-none"
          />
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-[#eee] px-2.5 py-2">
          {FILTERS.map(([f, label]) => (
            <button
              type="button"
              key={f}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={cx(
                "rounded-2xl px-3 py-[5px] text-[12.5px] font-medium whitespace-nowrap",
                filter === f
                  ? "bg-[#e8defc] text-royal-2"
                  : "bg-[#f0f2f5] text-[#54656f]",
              )}
            >
              {f === "unread" && total ? `Unread (${total})` : label}
            </button>
          ))}
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {!rows.length && (
            <li className="px-5 py-8 text-center text-[13px] text-muted">
              {q ? "Kuch nahi mila" : "Koi chat nahi. ✚ se shuru karo"}
            </li>
          )}
          {rows.map(({ c, last, unread, hit }) => {
            const prefix = !last?.from
              ? ""
              : last.from === me.id
                ? "You: "
                : c.type === "group"
                  ? `${nameOf(last.from).split(" ")[0]}: `
                  : "";
            return (
              <li key={c.id}>
                <button
                  type="button"
                  data-chat={titleOf(c)}
                  aria-current={current === c.id || undefined}
                  onClick={() => openChat(c.id)}
                  className={cx(
                    "flex w-full items-center gap-3 border-b border-[#f3f3f3] px-3.5 py-[11px] text-left transition-colors hover:bg-[#f4f0ff]",
                    current === c.id && "bg-[#f4f0ff]",
                  )}
                >
                  <ChatAvatar chat={c} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span
                        className={cx(
                          "truncate text-[14.5px]",
                          unread ? "font-bold" : "font-semibold",
                        )}
                      >
                        {titleOf(c)}
                      </span>
                      <span
                        className={cx(
                          "shrink-0 text-[11px]",
                          unread ? "font-semibold text-wa" : "text-muted",
                        )}
                      >
                        {last ? formatTime(last.ts) : ""}
                      </span>
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] text-muted">
                        {hit && "🔍 "}
                        {last ? prefix + previewText(last) : "Koi message nahi"}
                      </span>
                      {unread > 0 && (
                        <span
                          data-testid="unread"
                          className="min-w-5 shrink-0 rounded-[10px] bg-wa px-[7px] py-px text-center text-[11px] text-white"
                        >
                          {unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div
        className={cx(
          "flex min-w-0 flex-1 flex-col bg-[#efeae2]",
          !chat && "max-[700px]:hidden",
        )}
      >
        {chat ? (
          <ChatWindow
            key={chat.id}
            chat={chat}
            open={open}
            say={say}
            onBack={() => setCurrent(null)}
            onInfo={() => setSheet("info")}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-5 text-center text-sm text-muted">
            <span aria-hidden className="text-[44px]">
              💬
            </span>
            Koi chat select karo
            <small className="text-xs opacity-80">
              ✚ se nayi chat ya group banao
            </small>
          </div>
        )}
      </div>

      <div
        inert={!sheet}
        className={cx(
          "absolute inset-0 z-[6] flex flex-col bg-white transition-transform duration-300",
          sheet ? "translate-x-0" : "translate-x-[105%]",
        )}
      >
        <div
          className={cx(
            headBar,
            "flex items-center gap-2.5 px-3.5 py-3 text-white",
          )}
        >
          <button
            type="button"
            aria-label="Back"
            disabled={resetting}
            onClick={() => {
              if (sheet === "data") return setSheet("team");
              setSheet(null);
              setDataShown(false);
            }}
            className="h-[34px] w-[34px] shrink-0 rounded-full bg-white/15 text-lg disabled:opacity-40"
          >
            ←
          </button>
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: deliberately not discoverable */}
          {/* biome-ignore lint/a11y/noStaticElementInteractions: deliberately not discoverable */}
          <b
            onClick={sheet === "team" ? titleTap : undefined}
            className="flex-1 cursor-default select-none truncate py-1 text-base font-semibold"
          >
            {sheet && sheetTitle[sheet]}
          </b>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[560px] p-3.5">
            {sheet === "new" && (
              <NewChatSheet
                onGroup={() => setSheet("group")}
                onPick={(id) => guard(openDm(id).then(openChat))}
              />
            )}
            {sheet === "group" && (
              <NewGroupSheet
                onCreate={async (name, ids) =>
                  openChat(await createGroup(name, ids))
                }
              />
            )}
            {sheet === "info" && chat && (
              <GroupInfoSheet
                chat={chat}
                onAdd={(ids) =>
                  guard(addMembers(chat.id, ids).then(() => setSheet(null)))
                }
              />
            )}
            {sheet === "team" && (
              <TeamSheet
                say={say}
                onData={dataShown ? () => setSheet("data") : undefined}
              />
            )}
            {sheet === "data" && (
              <DataSheet busy={resetting} onBusy={setResetting} />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
