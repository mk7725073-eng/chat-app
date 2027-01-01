import { cx } from "@/utils/cx";

const CHOICES = [
  {
    label: "Photos & videos",
    icon: "🖼️",
    tone: "from-[#c061ff] to-[#7b2ff7]",
    accept: "image/*,video/*",
    shrink: true,
  },
  {
    label: "Camera",
    icon: "📷",
    tone: "from-[#ff7aa8] to-[#e0316e]",
    accept: "image/*",
    camera: true,
    shrink: true,
  },
  {
    label: "Document",
    icon: "📄",
    tone: "from-[#7f8cff] to-[#3f4fd8]",
    accept: undefined,
    shrink: false,
  },
];

/** The tray above the message box: where a file comes from. */
export function AttachMenu({
  onPick,
}: {
  /** `shrink`: photos may be made smaller. Documents go as they are. */
  onPick: (files: File[], shrink: boolean) => void;
}) {
  return (
    <fieldset
      aria-label="Attach"
      className="flex justify-around gap-2 border-t border-[#e6defc] bg-[#f6f3ff] px-3 py-3.5 sm:justify-start sm:gap-7 sm:px-5"
    >
      {CHOICES.map((c) => (
        <label
          key={c.label}
          className={cx(
            "flex w-[84px] cursor-pointer flex-col items-center gap-1.5 rounded-xl text-center text-xs text-[#54656f] has-focus-visible:ring-2 has-focus-visible:ring-royal",
            // elsewhere it would open the same file picker as Photos
            c.camera && "hidden pointer-coarse:flex",
          )}
        >
          <input
            type="file"
            multiple={!c.camera}
            accept={c.accept}
            capture={c.camera ? "environment" : undefined}
            className="sr-only"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              // so the same file can be picked again
              e.target.value = "";
              if (files.length) onPick(files, c.shrink);
            }}
          />
          <span
            aria-hidden
            className={cx(
              "flex h-[52px] w-[52px] items-center justify-center rounded-full bg-gradient-to-br text-2xl shadow",
              c.tone,
            )}
          >
            {c.icon}
          </span>
          {c.label}
        </label>
      ))}
    </fieldset>
  );
}
