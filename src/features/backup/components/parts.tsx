import type { ComponentProps } from "react";
import { sheetInput } from "@/features/conversations/components/sheets";
import { cx } from "@/utils/cx";
import type { Counts } from "../schemas/backup";
import { BackupError } from "../services/backup-file";
import type { Progress } from "../services/backup-service";

/** An input of a sheet, with its problem under it. */
export function Box({
  label,
  error,
  className,
  ...props
}: { label: string; error?: string } & ComponentProps<"input">) {
  return (
    <div className="mb-2">
      <input
        {...props}
        aria-label={label}
        aria-invalid={!!error}
        placeholder={label}
        className={cx(sheetInput, "mb-0", className)}
      />
      <Problem text={error} />
    </div>
  );
}

export const Problem = ({ text }: { text?: string | null }) =>
  text ? (
    <p role="alert" className="mx-0.5 mt-1 text-[12.5px] text-[#c0123f]">
      {text}
    </p>
  ) : null;

export const Note = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-[10px] bg-[#e9f9ef] px-3 py-2.5 text-[13px] leading-relaxed text-[#1f5a35]">
    {children}
  </div>
);

export const Warning = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-[10px] bg-[#fff3f6] px-3 py-2.5 text-[13px] leading-relaxed text-[#8f0f31]">
    {children}
  </div>
);

export const card = "rounded-2xl border border-[#ece6ff] bg-[#faf8ff] p-3.5";
export const plainButton =
  "btn w-full border border-[#d9cffb] bg-white text-royal-2 disabled:opacity-60";
export const deleteButton =
  "btn w-full bg-[#c0123f] text-white shadow-[0_5px_0_#7d0a28] active:translate-y-1 active:shadow-[0_1px_0_#7d0a28] disabled:opacity-60";

export function ProgressBar({ now }: { now: Progress }) {
  const { label, done, total } = now;
  return (
    <div aria-live="polite" className="mt-3 text-[12.5px] text-muted">
      {label}
      {total > 1 && ` ${Math.min(done, total)}/${total}`}… Ye screen khuli
      rakho.
      <progress
        aria-label={label}
        max={Math.max(total, 1)}
        value={Math.min(done, total)}
        className="mt-1 block h-2 w-full accent-royal"
      />
    </div>
  );
}

export const inWords = (c: Counts) =>
  `${c.members} members, ${c.chats} chats, ${c.messages} messages, ${c.files} files`;

/** What to show for an error; only ours say something useful. */
export const reason = (e: unknown) =>
  e instanceof BackupError
    ? e.message
    : "Nahi ho paya. Internet check karke dobara try karo.";
