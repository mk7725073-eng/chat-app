import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { chatStore } from "@/features/conversations/services/chat-store";
import { importForm } from "../schemas/backup";
import {
  importBackup,
  type Opened,
  openBackup,
} from "../services/backup-service";
import {
  Box,
  card,
  inWords,
  Note,
  Problem,
  ProgressBar,
  plainButton,
  Warning,
} from "./parts";
import { useRun } from "./use-run";

/** Opens a backup, says what is in it, and adds it to what is there now. */
export function ImportForm({
  onDone,
  onCancel,
}: {
  /** The numbers on screen are no longer right. */
  onDone: () => void;
  onCancel: () => void;
}) {
  const [opened, setOpened] = useState<(Opened & { code: string }) | null>(
    null,
  );
  const [done, setDone] = useState(false);
  const { run, progress, problem } = useRun();
  const form = useForm<z.input<typeof importForm>>({
    resolver: zodResolver(importForm),
    defaultValues: { password: "", code: "" },
  });

  if (done)
    return (
      <div className={card}>
        <Note>
          ✅ <b>Import ho gaya.</b> Wapas aaye members abhi <b>Disabled</b>{" "}
          hain: Team list mein “Enable + naya code” se unhe naya code do.
        </Note>
        <button
          type="button"
          className="btn btn-gold mt-3.5 w-full"
          onClick={onCancel}
        >
          Theek hai
        </button>
      </div>
    );

  if (opened)
    return (
      <div className={card}>
        <Note>
          {new Date(opened.content.createdAt).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}{" "}
          ka backup: <b>{inWords(opened.counts)}</b>
        </Note>
        <SameIds opened={opened} />
        <p className="mx-0.5 my-3 text-[13px] leading-relaxed text-muted">
          Sirf apni banayi hui backup file import karo. Import kuch delete nahi
          karta: jo abhi hai wo rahega, jo pehle se hai wo double nahi hoga.
          Test users nahi chahiye to pehle bina test users ke reset karo.
        </p>
        <Problem text={problem} />
        <div className="mt-2 flex flex-col gap-3">
          <button
            type="button"
            className="btn btn-gold w-full"
            disabled={!!progress}
            onClick={() =>
              run(
                "Import",
                (signal, report) =>
                  importBackup(opened, opened.code, signal, report).finally(
                    onDone,
                  ),
                () => setDone(true),
              )
            }
          >
            {progress ? "Import ho raha hai..." : "Import karo"}
          </button>
          <button
            type="button"
            className={plainButton}
            disabled={!!progress}
            onClick={() => setOpened(null)}
          >
            Wapas
          </button>
        </div>
        {progress && <ProgressBar now={progress} />}
      </div>
    );

  const busy = !!progress;
  return (
    <form
      noValidate
      className={card}
      onSubmit={form.handleSubmit(({ file, password, code }) =>
        run(
          "File khul rahi hai",
          () => openBackup(file, password),
          (found) => setOpened({ ...found, code }),
        ),
      )}
    >
      <Controller
        control={form.control}
        name="file"
        render={({ field: { onChange, onBlur, name, ref }, fieldState }) => (
          <Box
            ref={ref}
            name={name}
            type="file"
            label="Backup file (.pkb)"
            error={fieldState.error?.message}
            disabled={busy}
            onBlur={onBlur}
            onChange={(e) => onChange(e.target.files?.[0])}
            className="text-[14px]"
          />
        )}
      />
      {(
        [
          ["password", "Backup ka password"],
          ["code", "Aapka apna login code"],
        ] as const
      ).map(([name, label]) => (
        <Controller
          key={name}
          control={form.control}
          name={name}
          render={({ field, fieldState }) => (
            <Box
              {...field}
              type="password"
              label={label}
              error={fieldState.error?.message}
              disabled={busy}
              autoComplete="new-password"
              maxLength={name === "code" ? 72 : 200}
            />
          )}
        />
      ))}
      <Problem text={problem} />
      <button
        type="submit"
        className="btn btn-gold mt-1.5 w-full"
        disabled={busy}
      >
        {busy ? "Khul rahi hai..." : "File kholo"}
      </button>
    </form>
  );
}

/** Somebody else may have been given an old Player ID since the backup. */
function SameIds({ opened }: { opened: Opened }) {
  const now = chatStore.users();
  const same = opened.content.members.flatMap((old) => {
    const user = now.find((u) => u.uname === old.uname && u.id !== old.id);
    return user ? [{ old, user }] : [];
  });
  if (!same.length) return null;
  return (
    <div className="mt-3">
      <Warning>
        Ye Player ID backup ke baad dobara bani hain. Purani chats inhi ko
        milengi, to pehle dekh lo ki wahi log hain:
        {same.map(({ old, user }) => (
          <div key={user.id}>
            <b>{old.uname}</b>: pehle {old.name}, ab {user.name}
          </div>
        ))}
      </Warning>
    </div>
  );
}
