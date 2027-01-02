import { useState } from "react";
import type { Counts } from "../schemas/backup";
import type { ResetResult } from "../services/backup-actions";
import {
  type Backup,
  makeBackup,
  resetAll,
  saveBackup,
} from "../services/backup-service";
import {
  card,
  deleteButton,
  inWords,
  Note,
  Problem,
  plainButton,
  Warning,
} from "./parts";
import { SecretForm } from "./secret-form";
import { useRun } from "./use-run";

/** "Save a backup first?", then the code, then one last question, then the reset. */
export function ResetForm({
  counts,
  onBusy,
  onDone,
  onCancel,
}: {
  counts: Counts;
  /** While everything is being deleted, leaving would look like stopping it. */
  onBusy: (busy: boolean) => void;
  /** The numbers on screen are no longer right. */
  onDone: () => void;
  onCancel: () => void;
}) {
  const [withBackup, setWithBackup] = useState<boolean | null>(null);
  const [testTeam, setTestTeam] = useState(true);
  const [ready, setReady] = useState<{
    code: string;
    backup: Backup | null;
  } | null>(null);
  const [result, setResult] = useState<ResetResult | null>(null);
  const { run, progress, problem } = useRun();

  if (result)
    return <Result result={result} backup={ready?.backup} onClose={onCancel} />;

  if (withBackup === null)
    return (
      <div className={card}>
        <Warning>
          <b>{inWords(counts)}</b> hamesha ke liye delete honge, sabki personal
          chats bhi. Sirf aapka apna account bachega.
        </Warning>
        <p className="mx-0.5 mt-3.5 mb-3 text-[15px] font-semibold">
          Pehle poore data ka backup lena hai?
        </p>
        <div className="flex flex-col gap-3">
          <button
            type="button"
            className="btn btn-gold w-full"
            onClick={() => setWithBackup(true)}
          >
            Haan, backup lekar reset
          </button>
          <button
            type="button"
            className={plainButton}
            onClick={() => setWithBackup(false)}
          >
            Nahi, bina backup ke reset
          </button>
        </div>
        <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[13.5px]">
          <input
            type="checkbox"
            className="h-5 w-5 shrink-0 accent-royal"
            checked={testTeam}
            onChange={(e) => setTestTeam(e.target.checked)}
          />
          Reset ke baad 4 test users aur dummy messages banao
        </label>
      </div>
    );

  if (!ready)
    return (
      <div className={card}>
        <SecretForm
          backup={withBackup}
          submit={withBackup ? "Backup banao" : "Aage badho"}
          progress={progress}
          problem={problem}
          onSubmit={({ code, password }) => {
            if (!withBackup) return setReady({ code, backup: null });
            run(
              "Backup",
              (signal, report) =>
                makeBackup({ code, password }, signal, report),
              (backup) => {
                saveBackup(backup);
                setReady({ code, backup });
              },
            );
          }}
        />
      </div>
    );

  const { code, backup } = ready;
  return (
    <div className={card}>
      {backup ? (
        <>
          <BackupNote backup={backup} />
          <p className="mx-0.5 mt-3.5 mb-3 text-[15px] font-semibold">
            File save ho gayi? Ab sab delete karna hai?
          </p>
        </>
      ) : (
        <>
          <Warning>
            Koi backup nahi bana. <b>{inWords(counts)}</b> delete hone ke baad
            wapas nahi aayenge.
          </Warning>
          <p className="mx-0.5 mt-3.5 mb-3 text-[15px] font-semibold">
            Pakka sab delete karna hai?
          </p>
        </>
      )}
      <Problem text={problem} />
      <div className="mt-2 flex flex-col gap-3">
        {/* it may be done even so: whoever wants it again starts from the numbers */}
        {!problem && (
          <button
            type="button"
            className={deleteButton}
            disabled={!!progress}
            onClick={() => {
              onBusy(true);
              run(
                "Reset",
                () =>
                  resetAll(code, {
                    backup: backup?.counts ?? null,
                    testTeam,
                  }).finally(onDone),
                setResult,
              ).finally(() => onBusy(false));
            }}
          >
            {progress ? "Delete ho raha hai..." : "Haan, sab delete karo"}
          </button>
        )}
        <button
          type="button"
          className={plainButton}
          disabled={!!progress}
          onClick={onCancel}
        >
          {problem ? "Wapas" : "Nahi, rehne do"}
        </button>
      </div>
    </div>
  );
}

export function BackupNote({ backup }: { backup: Backup }) {
  return (
    <Note>
      ✅ Backup ban gaya aur khol kar check bhi ho gaya:{" "}
      {inWords(backup.counts)}.
      {backup.missing > 0 &&
        ` ${backup.missing} files server par pehle se nahi thi.`}
      <br />
      File: <b className="break-all">{backup.name}</b>
      <br />
      <button
        type="button"
        className="mt-1 font-semibold underline"
        onClick={() => saveBackup(backup)}
      >
        File nahi mili? Dobara download karo
      </button>
    </Note>
  );
}

function Result({
  result: { team, teamFailed, filesLeft },
  backup,
  onClose,
}: {
  result: ResetResult;
  /** still here, in case the download did not work */
  backup?: Backup | null;
  onClose: () => void;
}) {
  return (
    <div className={card}>
      <Note>
        ✅ <b>Reset ho gaya.</b> Ab sirf aapka account bacha hai
        {team ? ", aur ye test users:" : "."}
        {team && (
          <div data-testid="test-team" className="mt-1.5">
            {team.members.map((m) => (
              <div key={m.id}>
                <b>{m.id}</b> · {m.name}
              </div>
            ))}
            Sabka code: <b className="select-all">{team.code}</b>
            <br />
            <small>
              Code abhi likh lo, dobara nahi dikhega. Baad mein Team se naya
              code de sakte ho.
            </small>
          </div>
        )}
      </Note>
      {backup && (
        <div className="mt-3">
          <BackupNote backup={backup} />
        </div>
      )}
      {teamFailed && <Problem text="Test users poore nahi ban paye." />}
      {filesLeft && (
        <Problem text="Kuch purani files server par reh gayi. Agla reset unhe bhi hata dega." />
      )}
      <button
        type="button"
        className="btn btn-gold mt-3.5 w-full"
        onClick={onClose}
      >
        Theek hai
      </button>
    </div>
  );
}
