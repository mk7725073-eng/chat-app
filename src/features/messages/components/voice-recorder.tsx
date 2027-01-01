import { useEffect, useEffectEvent, useRef, useState } from "react";
import { VOICE_NAME } from "@/features/conversations/format";

// mp4 first: every browser plays it, while older iPhones cannot play webm
const TYPES = ["audio/mp4", "audio/webm"];

/** Takes the place of the message box and records until sent or cancelled. */
export function VoiceRecorder({
  onSend,
  onClose,
  say,
}: {
  onSend: (file: File) => void;
  onClose: () => void;
  say: (message: string) => void;
}) {
  const [seconds, setSeconds] = useState<number | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const refused = useEffectEvent((e: unknown) => {
    const denied = e instanceof DOMException && e.name === "NotAllowedError";
    say(denied ? "Mic ki permission do" : "Mic nahi mila");
    onClose();
  });
  const finished = useEffectEvent((chunks: Blob[], type: string) => {
    const ext = type.includes("mp4") ? "m4a" : "webm";
    onSend(new File(chunks, `${VOICE_NAME}.${ext}`, { type }));
    onClose();
  });

  // unmounting, as when the chat is locked, always turns the microphone off
  useEffect(() => {
    let gone = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = async () => {
      // missing on plain http
      if (!navigator.mediaDevices) throw new Error("No microphone");
      const opened = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream = opened;
      if (gone) return release();
      const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(opened, type ? { mimeType: type } : {});
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        if (!gone) finished(chunks, rec.mimeType.split(";")[0] || "audio/webm");
      };
      rec.start();
      recorder.current = rec;
      const from = Date.now();
      setSeconds(0);
      timer = setInterval(
        () => setSeconds(Math.floor((Date.now() - from) / 1000)),
        250,
      );
    };
    const release = () => {
      for (const track of stream?.getTracks() ?? []) track.stop();
    };
    start().catch((e) => !gone && refused(e));
    return () => {
      gone = true;
      clearInterval(timer);
      release();
    };
  }, []);

  return (
    <div className="flex items-center gap-2 bg-[#f6f3ff] p-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
      <button
        type="button"
        aria-label="Cancel recording"
        onClick={onClose}
        className="h-11 w-11 shrink-0 rounded-full text-xl hover:bg-[#ece6ff]"
      >
        🗑
      </button>
      <div className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white px-4 text-sm">
        <span
          aria-hidden
          className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-[#e0243f]"
        />
        {seconds === null ? (
          <span className="truncate text-muted">Mic khul raha hai...</span>
        ) : (
          <>
            <span data-testid="recorded">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </span>
            <span className="truncate text-muted">Recording...</span>
          </>
        )}
      </div>
      <button
        type="button"
        aria-label="Send voice message"
        disabled={!seconds}
        onClick={() => recorder.current?.stop()}
        className="h-11 w-11 shrink-0 rounded-full bg-gradient-to-br from-[#7b46ff] to-[#4b23b5] text-lg text-white disabled:opacity-50"
      >
        ➤
      </button>
    </div>
  );
}
