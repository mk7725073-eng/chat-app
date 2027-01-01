import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { sfx } from "@/features/profile/sound";
import { Dialog, Field, sheetCard } from "@/features/shell/dialog";
import { loginSchema } from "../schemas/auth";
import { Locked, login, Refused } from "../services/auth-service";
import { lockout } from "../services/lockout";

/* Looks like a normal game "Cloud Save" sign-in. */
export function LoginModal({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: (mustChange: boolean) => void;
}) {
  const [show, setShow] = useState(false);
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { id: "", code: "" },
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `open` re-runs the reset
  useEffect(() => {
    // also on close, so the code does not stay in memory
    form.reset();
    if (!open) setShow(false);
  }, [open, form]);

  const submit = form.handleSubmit(async ({ id, code }) => {
    const fail = (message: string) => {
      form.setError("code", { message });
      sfx("bad");
    };
    const left = lockout.left();
    if (left) return fail(`Too many attempts. Try after ${left}s`);
    try {
      const me = await login(id, code);
      lockout.reset();
      onSuccess(me.mustChange);
    } catch (e) {
      if (e instanceof Locked) return;
      // the code may be right, so it stays in the box and is not counted
      if (!(e instanceof Refused))
        return fail("Connection problem. Internet check karke dobara try karo");
      lockout.fail();
      form.setValue("code", "");
      fail("Invalid Player ID or code");
    }
  });
  const errors = form.formState.errors;

  return (
    <Dialog open={open} onClose={onClose} label="Cloud save">
      <form onSubmit={submit} noValidate className={sheetCard}>
        <h2 className="mb-1 font-game text-2xl font-semibold">☁️ Cloud Save</h2>
        <p className="mb-3 text-xs text-[#5a4a7a]">
          Player ID se sign in karke progress sync karo
        </p>
        <Controller
          control={form.control}
          name="id"
          render={({ field, fieldState }) => (
            <Field
              label="Player ID"
              autoFocus
              autoCapitalize="off"
              value={field.value}
              onChange={field.onChange}
              isInvalid={!!fieldState.error}
            />
          )}
        />
        <Controller
          control={form.control}
          name="code"
          render={({ field, fieldState }) => (
            <Field
              label="Code"
              type={show ? "text" : "password"}
              className="mt-2"
              value={field.value}
              onChange={field.onChange}
              isInvalid={!!fieldState.error}
            />
          )}
        />
        <button
          type="button"
          aria-pressed={show}
          className="mt-1.5 text-xs text-royal"
          onClick={() => setShow(!show)}
        >
          {show ? "hide" : "show"}
        </button>
        <div role="alert" className="my-1.5 min-h-4 text-xs text-[#c0123f]">
          {errors.id?.message ?? errors.code?.message}
        </div>
        <div className="flex justify-center gap-2">
          <button
            type="button"
            className="btn btn-ghost-dark"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-gold"
            disabled={form.formState.isSubmitting}
          >
            {form.formState.isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
