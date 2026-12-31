import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { Dialog, Field, sheetCard } from "@/features/shell/dialog";
import { changeCodeSchema } from "../schemas/auth";
import { changeCode, Locked } from "../services/auth-service";

const FIELDS = [
  ["current", "Purana code"],
  ["code", "New code"],
  ["confirm", "Confirm code"],
] as const;

export function ChangeCodeModal({
  open,
  forced,
  onClose,
  onDone,
}: {
  open: boolean;
  forced: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const form = useForm({
    resolver: zodResolver(changeCodeSchema),
    defaultValues: { current: "", code: "", confirm: "" },
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `open` re-runs the reset
  useEffect(() => {
    // on open and on close, so the code does not stay in memory
    form.reset();
  }, [open, form]);

  const submit = form.handleSubmit(async ({ code, current }) => {
    if (!forced && !current)
      return form.setError("current", { message: "Purana code likho" });
    try {
      await changeCode(code, current);
      onDone();
    } catch (e) {
      if (e instanceof Locked) return;
      form.setError("confirm", {
        message:
          e instanceof Error ? e.message : "Save nahi hua. Dobara try karo.",
      });
    }
  });
  const errors = form.formState.errors;

  return (
    <Dialog
      open={open}
      onClose={forced ? undefined : onClose}
      label="Change code"
    >
      <form onSubmit={submit} noValidate className={sheetCard}>
        <h2 className="mb-1 font-game text-2xl font-semibold">Change Code</h2>
        <p className="mb-3 text-xs text-[#5a4a7a]">
          {forced
            ? "Pehli baar: apna naya code set karo (kam se kam 8 characters). Bhoolna mat."
            : "Kam se kam 8 characters. Bhoolna mat."}
        </p>
        {FIELDS.filter(([name]) => !forced || name !== "current").map(
          ([name, label]) => (
            <Controller
              key={name}
              control={form.control}
              name={name}
              render={({ field, fieldState }) => (
                <Field
                  label={label}
                  type="password"
                  autoFocus={name === (forced ? "code" : "current")}
                  className="mt-2"
                  value={field.value}
                  onChange={field.onChange}
                  isInvalid={!!fieldState.error}
                />
              )}
            />
          ),
        )}
        <div role="alert" className="my-1.5 min-h-4 text-xs text-[#c0123f]">
          {errors.current?.message ??
            errors.code?.message ??
            errors.confirm?.message}
        </div>
        <div className="flex justify-center gap-2">
          {!forced && (
            <button
              type="button"
              className="btn btn-ghost-dark"
              onClick={onClose}
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            className="btn btn-gold"
            disabled={form.formState.isSubmitting}
          >
            {form.formState.isSubmitting ? "..." : "Save"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
