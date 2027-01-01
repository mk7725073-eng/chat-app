import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { setDraft, takeDraft, useDraft } from "../services/drafts";
import { AttachMenu } from "./attach-menu";
import { VoiceRecorder } from "./voice-recorder";

const EMOJIS = "👍 🙏 😊 😂 ❤️ 🔥 ✅ 👌 🎉 😮 😢 🤝 💯 👏 ⏰ 📦".split(" ");
/** The same limit as in the database. */
const MAX_TEXT = 4000;

/**
 * The message box with its emoji, attach and voice controls. It keeps its own
 * state, so typing does not draw the whole chat again.
 */
export function Composer({
  chatId,
  replyingTo,
  say,
  onSend,
  onPick,
  onVoice,
}: {
  chatId: string;
  /** moves the cursor into the box when a reply is picked */
  replyingTo: string | undefined;
  say: (message: string) => void;
  /** `sentAs`: the id this same text was already sent with, without success */
  onSend: (text: string, sentAs?: string) => void;
  onPick: (files: File[], shrink: boolean) => void;
  onVoice: (file: File) => void;
}) {
  const text = useDraft(chatId);
  const [tray, setTray] = useState<"emoji" | "attach" | null>(null);
  const [recording, setRecording] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);

  // typing straight away on wide screens
  useEffect(() => {
    if (window.innerWidth > 700) input.current?.focus();
  }, []);
  useEffect(() => {
    if (replyingTo) input.current?.focus();
  }, [replyingTo]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the box grows with its text
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 110)}px`;
  }, [text, recording]);

  const send = () => {
    const value = text.trim();
    if (!value) return;
    if (value.length > MAX_TEXT)
      return say(`Message bahut lamba hai (max ${MAX_TEXT} akshar)`);
    const sentAs = takeDraft(chatId);
    setTray(null);
    onSend(value, sentAs);
  };

  return (
    <>
      {tray === "attach" && (
        <AttachMenu
          onPick={(files, shrink) => {
            setTray(null);
            onPick(files, shrink);
          }}
        />
      )}
      {tray === "emoji" && (
        <div className="flex flex-wrap gap-0.5 border-t border-[#e6defc] bg-[#f6f3ff] px-2.5 py-1.5">
          {EMOJIS.map((e) => (
            <button
              type="button"
              key={e}
              onClick={() => {
                setDraft(chatId, (t) => t + e);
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
          onSend={onVoice}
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
            maxLength={MAX_TEXT}
            value={text}
            onChange={(e) => {
              const { value } = e.target;
              setDraft(chatId, () => value);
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
    </>
  );
}
