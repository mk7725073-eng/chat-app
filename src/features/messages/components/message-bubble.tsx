import { memo } from "react";
import { nameColor } from "@/features/conversations/components/person";
import { hm, previewText } from "@/features/conversations/format";
import type { Message } from "@/features/conversations/types";
import { cx } from "@/utils/cx";
import { Attachment } from "./attachment";
import { Highlight } from "./highlight";

export type ReadState = "Sent" | "Read" | "Read by all";

const messageButton =
  "h-[26px] w-[26px] rounded-full bg-white text-[13px] text-[#54656f] shadow pointer-coarse:h-8 pointer-coarse:w-8";

export interface MessageActions {
  onOpen: (m: Message) => void;
  onDownload: (m: Message) => void;
  onReply: (m: Message) => void;
  onDelete: (m: Message) => void;
}

/** One message. Memoised: in a long chat only the bubbles that changed are drawn again. */
export const MessageBubble = memo(function MessageBubble({
  message: m,
  out,
  sender,
  senderName,
  state,
  quoted,
  quotedName,
  query,
  deleting,
  removing,
  actions,
}: {
  message: Message;
  /** one's own message */
  out: boolean;
  /** who wrote it, shown in a group */
  sender: string | null;
  senderName: string;
  state: ReadState | null;
  /** the message this one answers, if it is loaded */
  quoted: Message | undefined;
  quotedName: string;
  query: string;
  /** the delete button asks for a second tap */
  deleting: boolean;
  removing: boolean;
  /** must stay the same object */
  actions: MessageActions;
}) {
  return (
    <div
      data-msg={out ? "out" : "in"}
      className={cx(
        "group relative max-w-[78%] animate-pop rounded-[10px] px-2.5 pt-1.5 pb-[3px] text-sm leading-snug whitespace-pre-wrap wrap-anywhere shadow-[0_1px_.5px_rgba(0,0,0,.12)]",
        out
          ? "self-end rounded-tr-sm bg-[#d9fdd3]"
          : "self-start rounded-tl-sm bg-white max-[480px]:max-w-[84%]",
        removing && "opacity-50",
      )}
    >
      {sender && (
        <div className={cx("mb-px text-xs font-semibold", nameColor(sender))}>
          {senderName}
        </div>
      )}
      {m.reply && (
        <div className="mt-0.5 mb-1 max-h-[58px] overflow-hidden rounded-md border-l-[3px] border-royal bg-black/5 px-2 py-1 text-xs text-[#54656f]">
          <b className="block text-[11.5px] text-royal">{quotedName}</b>
          {quoted ? previewText(quoted).slice(0, 80) : "Purana message"}
        </div>
      )}
      {m.file && (
        <Attachment
          message={m}
          file={m.file}
          query={query}
          onOpen={() => actions.onOpen(m)}
          onDownload={() => actions.onDownload(m)}
        />
      )}
      {m.deleted ? (
        <i className="text-muted">{previewText(m)}</i>
      ) : (
        <Highlight text={m.text} query={query} />
      )}
      <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-muted">
        {hm(m.ts)}
        {state && (
          <span
            role="img"
            aria-label={state}
            className={cx(
              "text-[11px] tracking-[-2px]",
              state === "Read by all" ? "text-[#34b7f1]" : "text-[#8696a0]",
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
            deleting && "opacity-100!",
          )}
        >
          {out && (
            <button
              type="button"
              aria-label={
                deleting ? "Pakka? Sabke liye delete" : "Delete for everyone"
              }
              onClick={() => actions.onDelete(m)}
              className={cx(
                messageButton,
                deleting &&
                  "w-auto bg-[#e0243f] px-2.5 pointer-coarse:w-auto text-xs font-semibold text-white",
              )}
            >
              {deleting ? "Delete?" : "🗑"}
            </button>
          )}
          {!deleting && (
            <button
              type="button"
              aria-label="Reply"
              onClick={() => actions.onReply(m)}
              className={messageButton}
            >
              ↩
            </button>
          )}
        </div>
      )}
    </div>
  );
});
