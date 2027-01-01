import { useState } from "react";
import {
  fileKind,
  formatSize,
  KIND_ICON,
} from "@/features/conversations/format";
import { cx } from "@/utils/cx";
import { useObjectUrl } from "../use-object-url";

const round =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg text-white outline-none focus-visible:ring-2 focus-visible:ring-gold";

/** Covers the panel: look at the picked files, add a caption, send. */
export function SendPreview({
  files,
  onChange,
  onSend,
}: {
  files: File[];
  /** an empty list closes the preview */
  onChange: (files: File[]) => void;
  onSend: (caption: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [caption, setCaption] = useState("");
  const at = Math.min(index, files.length - 1);
  return (
    <div
      role="dialog"
      aria-label="Send files"
      className="absolute inset-0 z-[7] flex flex-col bg-gradient-to-b from-[#1b0d4d] to-[#0c0627] text-cream"
    >
      <div className="flex items-center gap-2 p-2.5">
        <button
          type="button"
          aria-label="Cancel"
          onClick={() => onChange([])}
          className={cx(round, "bg-white/10")}
        >
          ✕
        </button>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {files[at].name}
        </span>
        <button
          type="button"
          aria-label="Remove this file"
          onClick={() => onChange(files.filter((_, i) => i !== at))}
          className={cx(round, "bg-white/10")}
        >
          🗑
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center px-3">
        <Large file={files[at]} />
      </div>
      {files.length > 1 && (
        <div className="flex shrink-0 gap-2 overflow-x-auto px-3 pt-3 pb-1">
          {files.map((file, i) => (
            <button
              type="button"
              // biome-ignore lint/suspicious/noArrayIndexKey: the same file can be picked twice
              key={i}
              aria-label={`File ${i + 1}: ${file.name}`}
              aria-current={i === at || undefined}
              onClick={() => setIndex(i)}
              className={cx(
                "h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2",
                i === at ? "border-gold" : "border-white/20",
              )}
            >
              <Thumb file={file} />
            </button>
          ))}
        </div>
      )}
      <form
        className="flex items-center gap-2 p-2.5 pb-[max(10px,env(safe-area-inset-bottom))]"
        onSubmit={(e) => {
          e.preventDefault();
          onSend(caption.trim());
        }}
      >
        <input
          aria-label="Caption"
          placeholder="Caption likho..."
          value={caption}
          maxLength={4000}
          autoComplete="off"
          onChange={(e) => setCaption(e.target.value)}
          className="h-11 min-w-0 flex-1 rounded-full bg-white px-4 text-sm text-ink outline-none max-[700px]:text-base"
        />
        <button
          type="submit"
          aria-label={files.length > 1 ? `Send ${files.length} files` : "Send"}
          className={cx(
            round,
            "relative bg-gradient-to-br from-[#7b46ff] to-[#4b23b5]",
          )}
        >
          ➤
          {files.length > 1 && (
            <span className="absolute -top-1 -right-1 min-w-5 rounded-full bg-wa px-1 text-xs leading-5">
              {files.length}
            </span>
          )}
        </button>
      </form>
    </div>
  );
}

function Large({ file }: { file: File }) {
  const url = useObjectUrl(file);
  const kind = fileKind(file.type);
  if (kind === "image")
    return (
      // biome-ignore lint/performance/noImgElement: a local file, nothing to optimise
      <img
        src={url}
        alt={file.name}
        className="max-h-full max-w-full rounded-xl object-contain"
      />
    );
  if (kind === "video")
    return (
      // biome-ignore lint/a11y/useMediaCaption: the member's own recording
      <video
        src={url}
        controls
        controlsList="nofullscreen nodownload"
        disablePictureInPicture
        playsInline
        className="max-h-full max-w-full rounded-xl"
      />
    );
  return (
    <div className="flex max-w-full flex-col items-center gap-2 rounded-3xl bg-white/10 px-8 py-10 text-center">
      <span aria-hidden className="text-[64px] leading-none">
        {KIND_ICON[kind]}
      </span>
      <b className="max-w-full font-medium wrap-anywhere">{file.name}</b>
      <small className="opacity-75">{formatSize(file.size)}</small>
    </div>
  );
}

function Thumb({ file }: { file: File }) {
  const url = useObjectUrl(file);
  const kind = fileKind(file.type);
  if (kind === "image")
    // biome-ignore lint/performance/noImgElement: a local file, nothing to optimise
    return <img src={url} alt="" className="h-full w-full object-cover" />;
  return (
    <span aria-hidden className="text-2xl">
      {KIND_ICON[kind]}
    </span>
  );
}
