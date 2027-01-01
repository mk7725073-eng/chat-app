import { fileKind } from "@/features/conversations/format";
import type { FileInfo, Message } from "@/features/conversations/types";
import { useFileUrl } from "../services/file-service";

const round =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-lg outline-none focus-visible:ring-2 focus-visible:ring-gold";

/** A photo or video as large as the panel. It stays inside the panel, so the
    game button that closes everything is never covered. */
export function MediaViewer({
  message,
  file,
  title,
  onClose,
  onDownload,
}: {
  message: Message;
  file: FileInfo;
  title: string;
  onClose: () => void;
  onDownload: () => void;
}) {
  const { url, attempt, failed, onError, onLoad } = useFileUrl(message.id);
  const video = fileKind(file.type) === "video";
  return (
    <div
      role="dialog"
      aria-label={video ? "Video" : "Photo"}
      className="absolute inset-0 z-[7] flex flex-col bg-[#0c0627] text-cream"
    >
      <div className="flex items-center gap-2 p-2.5">
        <button
          type="button"
          aria-label="Close"
          // biome-ignore lint/a11y/noAutofocus: opened by a tap on the picture
          autoFocus
          onClick={onClose}
          className={round}
        >
          ✕
        </button>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {title}
        </span>
        <button
          type="button"
          aria-label="Download"
          onClick={onDownload}
          className={round}
        >
          ⬇
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-2 pt-0">
        {failed ? (
          <p className="p-6 text-center text-sm">
            Yahan nahi khula. Download karke dekho.
          </p>
        ) : !url ? (
          <p className="text-sm opacity-75">Khul raha hai...</p>
        ) : video ? (
          // biome-ignore lint/a11y/useMediaCaption: members' own recordings
          <video
            key={attempt}
            src={url}
            controls
            // full screen would cover the game button and swallow the first Esc
            controlsList="nofullscreen nodownload"
            disablePictureInPicture
            autoPlay
            playsInline
            onLoadedMetadata={onLoad}
            onError={onError}
            className="max-h-full max-w-full"
          />
        ) : (
          // biome-ignore lint/performance/noImgElement: a private, short-lived link
          <img
            key={attempt}
            src={url}
            alt={message.text || "Photo"}
            onLoad={onLoad}
            onError={onError}
            className="max-h-full max-w-full object-contain"
          />
        )}
      </div>
      {message.text && (
        <p className="max-h-[25%] overflow-y-auto px-4 pt-1 pb-[max(14px,env(safe-area-inset-bottom))] text-center text-sm whitespace-pre-wrap wrap-anywhere">
          {message.text}
        </p>
      )}
    </div>
  );
}
