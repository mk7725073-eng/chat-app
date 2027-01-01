import {
  fileKind,
  formatSize,
  previewText,
} from "@/features/conversations/format";
import type { FileInfo, Message } from "@/features/conversations/types";
import { cx } from "@/utils/cx";
import { useFileUrl } from "../services/file-service";
import {
  cancelUpload,
  retryUpload,
  type Upload,
} from "../services/upload-queue";
import { useObjectUrl } from "../use-object-url";
import { Highlight } from "./highlight";

// one fixed size, so the list does not jump while pictures load
const tile =
  "relative block h-[200px] w-[min(260px,60vw)] max-w-full overflow-hidden rounded-lg bg-black/10";

/** The file inside a message bubble. */
export function Attachment({
  message,
  file,
  query,
  onOpen,
  onDownload,
}: {
  message: Message;
  file: FileInfo;
  query: string;
  onOpen: () => void;
  onDownload: () => void;
}) {
  const kind = fileKind(file.type);
  if (kind === "audio") return <Audio message={message} />;
  if (kind === "document")
    return (
      <button
        type="button"
        aria-label={`Download ${file.name}`}
        onClick={onDownload}
        className="my-0.5 flex w-[min(260px,60vw)] max-w-full items-center gap-2.5 rounded-lg bg-black/5 p-2.5 text-left hover:bg-black/10"
      >
        <span aria-hidden className="text-3xl leading-none">
          📄
        </span>
        <span className="min-w-0 flex-1">
          <b className="line-clamp-2 text-[13px] font-medium wrap-anywhere">
            <Highlight text={file.name} query={query} />
          </b>
          <small className="text-[11px] text-muted">
            {extension(file.name)}
            {formatSize(file.size)}
          </small>
        </span>
        <span aria-hidden className="text-lg text-royal">
          ⬇
        </span>
      </button>
    );
  return <Media message={message} kind={kind} onOpen={onOpen} />;
}

const extension = (name: string) => {
  const ext = /\.([^.]{1,5})$/.exec(name)?.[1];
  return ext ? `${ext.toUpperCase()} · ` : "";
};

function Media({
  message,
  kind,
  onOpen,
}: {
  message: Message;
  kind: "image" | "video";
  onOpen: () => void;
}) {
  const { url, failed, onError } = useFileUrl(message.id);
  return (
    <button
      type="button"
      aria-label={kind === "image" ? "Open photo" : "Play video"}
      onClick={onOpen}
      className={cx(tile, "my-0.5")}
    >
      {url && !failed && kind === "image" && (
        // biome-ignore lint/performance/noImgElement: a private, short-lived link
        <img
          src={url}
          alt=""
          loading="lazy"
          onError={onError}
          className="h-full w-full object-cover"
        />
      )}
      {url && !failed && kind === "video" && (
        <video
          // the time makes iPhones draw a first frame
          src={`${url}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          onError={onError}
          className="pointer-events-none h-full w-full bg-black object-cover"
        />
      )}
      {kind === "video" && (
        <span
          aria-hidden
          className="absolute top-1/2 left-1/2 flex h-12 w-12 -translate-1/2 items-center justify-center rounded-full bg-black/55 pl-1 text-xl text-white"
        >
          ▶
        </span>
      )}
      {failed && kind === "image" && (
        <span className="flex h-full items-center justify-center text-xs text-muted">
          Photo load nahi hui
        </span>
      )}
    </button>
  );
}

function Audio({ message }: { message: Message }) {
  const { url, failed, onError } = useFileUrl(message.id);
  if (failed)
    return <p className="py-2 text-xs text-muted">Audio load nahi hua</p>;
  return (
    // biome-ignore lint/a11y/useMediaCaption: voice messages have no captions
    <audio
      src={url}
      controls
      controlsList="nodownload noplaybackrate"
      preload="metadata"
      aria-label="Voice message"
      onError={onError}
      className="my-1 h-11 w-[min(260px,60vw)] max-w-full"
    />
  );
}

/** A file still on its way, shown like a message of one's own. */
export function UploadBubble({ upload }: { upload: Upload }) {
  const url = useObjectUrl(upload.file);
  const { key, file, text, error } = upload;
  const percent = Math.round(upload.progress * 100);
  return (
    <div
      data-testid="upload"
      className="max-w-[78%] self-end rounded-[10px] rounded-tr-sm bg-[#d9fdd3] px-2.5 py-1.5 text-sm shadow-[0_1px_.5px_rgba(0,0,0,.12)]"
    >
      {fileKind(file.type) === "image" ? (
        <div className={tile}>
          {/* biome-ignore lint/performance/noImgElement: a local file */}
          <img
            src={url}
            alt=""
            className="h-full w-full object-cover opacity-70"
          />
        </div>
      ) : (
        <p className="w-[min(260px,60vw)] max-w-full truncate text-[13px] font-medium">
          {previewText({ text: "", file, deleted: false })}
        </p>
      )}
      {text && <p className="mt-1 wrap-anywhere">{text}</p>}
      <div className="mt-1.5 flex items-center gap-2 text-xs">
        {error ? (
          <>
            <span role="alert" className="min-w-0 flex-1 text-[#c0123f]">
              {error}
            </span>
            <button
              type="button"
              onClick={() => retryUpload(key)}
              className="min-h-8 px-1 font-semibold text-royal"
            >
              Dobara bhejo
            </button>
          </>
        ) : (
          <>
            <div
              role="progressbar"
              aria-label="Uploading"
              aria-valuenow={percent}
              className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-black/10"
            >
              <div
                className="h-full rounded-full bg-wa transition-[width]"
                style={{ width: `${percent}%` }}
              />
            </div>
            <span className="text-muted">{percent}%</span>
          </>
        )}
        <button
          type="button"
          aria-label="Cancel upload"
          onClick={() => cancelUpload(key)}
          className="h-8 w-8 rounded-full text-[#54656f] hover:bg-black/5"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
