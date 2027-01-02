import { useEffect, useState } from "react";
import {
  sheetList,
  sheetRow,
} from "@/features/conversations/components/sheets";
import { chatStore } from "@/features/conversations/services/chat-store";
import { cx } from "@/utils/cx";
import type { Counts } from "../schemas/backup";
import {
  type Backup,
  loadCounts,
  makeBackup,
  saveBackup,
} from "../services/backup-service";
import { ImportForm } from "./import-form";
import { card, inWords, plainButton } from "./parts";
import { BackupNote, ResetForm } from "./reset-form";
import { SecretForm } from "./secret-form";
import { useRun } from "./use-run";

type Job = "backup" | "import" | "reset";

const JOBS: [Job, icon: string, title: string, hint: string][] = [
  ["backup", "💾", "Backup lo", "Sab kuch ek password wali file mein"],
  ["import", "📥", "Backup import karo", "Purani file se data wapas lao"],
  ["reset", "🗑️", "Sab reset karo", "Members, chats aur files delete"],
];

/** For the admin: backup, import and reset of everything. */
export function DataSheet({
  busy,
  onBusy,
}: {
  /** A reset is running, so there is no way back. */
  busy: boolean;
  onBusy: (busy: boolean) => void;
}) {
  const [job, setJob] = useState<Job | null>(null);
  /** the last numbers known */
  const [counts, setCounts] = useState<Counts | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `round` asks again
  useEffect(() => {
    const stop = new AbortController();
    setFailed(false);
    loadCounts(stop.signal).then(
      (now) => !stop.signal.aborted && setCounts(now),
      () => !stop.signal.aborted && setFailed(true),
    );
    return () => stop.abort();
  }, [round]);
  if (chatStore.me()?.role !== "admin") return null;

  const reload = () => setRound((n) => n + 1);
  const close = () => setJob(null);
  return (
    <>
      <p aria-live="polite" className="mx-0.5 mb-3 text-[13px] text-muted">
        {failed ? (
          <>
            Ginti nahi aayi.{" "}
            <button type="button" className="underline" onClick={reload}>
              Dobara try karo
            </button>
          </>
        ) : counts ? (
          `Abhi: ${inWords(counts)}`
        ) : (
          "Ginti ho rahi hai..."
        )}
      </p>
      {!job && (
        <div className={sheetList}>
          {JOBS.map(([key, icon, title, hint]) => (
            <button
              type="button"
              key={key}
              // a reset says what it deletes, so it needs the numbers
              disabled={key === "reset" && !counts}
              onClick={() => setJob(key)}
              className={cx(
                sheetRow,
                "py-3 hover:bg-[#faf8ff] disabled:opacity-50",
                key === "reset" && "text-[#c0123f]",
              )}
            >
              <span aria-hidden className="text-[22px]">
                {icon}
              </span>
              <span className="min-w-0">
                <b className="block text-[14.5px] font-semibold">{title}</b>
                <small className="block text-xs text-muted">{hint}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      {job === "backup" && <BackupForm />}
      {job === "import" && <ImportForm onDone={reload} onCancel={close} />}
      {job === "reset" && counts && (
        <ResetForm
          counts={counts}
          onBusy={onBusy}
          onDone={reload}
          onCancel={close}
        />
      )}
      {job && !busy && (
        <button
          type="button"
          onClick={close}
          className="mx-auto mt-4 block p-2 text-[13px] font-medium text-royal underline"
        >
          ← Peeche
        </button>
      )}
    </>
  );
}

function BackupForm() {
  const [backup, setBackup] = useState<Backup | null>(null);
  const { run, progress, problem } = useRun();
  return (
    <div className={card}>
      {backup ? (
        <>
          <BackupNote backup={backup} />
          <button
            type="button"
            className={cx(plainButton, "mt-3.5")}
            onClick={() => setBackup(null)}
          >
            Ek aur backup lo
          </button>
        </>
      ) : (
        <SecretForm
          backup
          submit="Backup banao"
          progress={progress}
          problem={problem}
          onSubmit={(secrets) =>
            run(
              "Backup",
              (signal, report) => makeBackup(secrets, signal, report),
              (made) => {
                saveBackup(made);
                setBackup(made);
              },
            )
          }
        />
      )}
    </div>
  );
}
