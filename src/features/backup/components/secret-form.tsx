import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { backupForm, codeForm } from "../schemas/backup";
import type { Progress } from "../services/backup-service";
import { Box, Problem, ProgressBar } from "./parts";

const FIELDS = [
  ["password", "Backup ka naya password"],
  ["confirm", "Wahi password dobara"],
  ["code", "Aapka apna login code"],
] as const;

/** Asks for the admin's own code and, for a backup, for its new password. */
export function SecretForm({
  backup,
  submit,
  progress,
  problem,
  onSubmit,
}: {
  backup: boolean;
  submit: string;
  progress: Progress | null;
  problem: string | null;
  onSubmit: (v: { password: string; code: string }) => void;
}) {
  const form = useForm({
    resolver: zodResolver(backup ? backupForm : codeForm),
    defaultValues: { password: "", confirm: "", code: "" },
  });
  return (
    <form noValidate onSubmit={form.handleSubmit((v) => onSubmit(v))}>
      {FIELDS.filter(([name]) => backup || name === "code").map(
        ([name, label]) => (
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
                disabled={!!progress}
                // "off" would fill in a code that the browser has saved
                autoComplete="new-password"
                maxLength={name === "code" ? 72 : 200}
              />
            )}
          />
        ),
      )}
      {backup && (
        <p className="mx-0.5 mb-2 text-[12.5px] leading-relaxed text-muted">
          Password kam se kam 10 characters ka. Kahin likh lo: iske bina backup
          kabhi nahi khulega. Backup mein sabki personal chats bhi hoti hain.
        </p>
      )}
      <Problem text={problem} />
      <button
        type="submit"
        className="btn btn-gold mt-1.5 w-full"
        disabled={!!progress}
      >
        {progress ? "Ruko..." : submit}
      </button>
      {progress && <ProgressBar now={progress} />}
    </form>
  );
}
