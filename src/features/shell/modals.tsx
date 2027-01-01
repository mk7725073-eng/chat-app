import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import type { Bonus } from "@/features/profile/progress";
import { sfx } from "@/features/profile/sound";
import { cx } from "@/utils/cx";
import { Dialog, Field, rewardCard, sheetCard } from "./dialog";

export interface Result {
  win: boolean;
  stars: number;
  title: string;
  text: string;
  coins: number;
  daily: boolean;
  newBest: boolean;
}

export function ResultModal({
  result,
  onHome,
  onAgain,
}: {
  result: Result | null;
  onHome: () => void;
  onAgain: () => void;
}) {
  const [lit, setLit] = useState(0);
  useEffect(() => {
    setLit(0);
    if (!result?.win) return;
    const timers = Array.from({ length: result.stars }, (_, i) =>
      setTimeout(
        () => {
          setLit(i + 1);
          sfx("star");
        },
        350 + i * 320,
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [result]);

  return (
    <Dialog open={!!result} label="Result" className="z-[80]">
      {result && (
        <div
          data-testid="result"
          className={cx(rewardCard, "pt-[34px] pb-[26px]")}
        >
          <div
            className={cx(
              "result-rib bg-gradient-to-b",
              result.win
                ? "from-[#5be37a] to-[#1f9e42]"
                : "from-[#ff7a9a] to-[#d61f5a]",
            )}
          >
            {result.win ? "YOU WIN!" : "TRY AGAIN"}
          </div>
          <div aria-hidden className="text-[54px]">
            {result.win ? "🏆" : "💔"}
          </div>
          {result.win && (
            <div
              role="img"
              aria-label={`${result.stars} of 3 stars`}
              className="my-0.5 flex min-h-10 justify-center gap-1.5 text-[44px]"
            >
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={cx(
                    "transition-all duration-300",
                    i < lit
                      ? "scale-100 opacity-100"
                      : "scale-[.6] opacity-20 grayscale",
                  )}
                >
                  ⭐
                </span>
              ))}
            </div>
          )}
          <h2 className="my-1 font-game text-[30px] font-bold">
            {result.title}
          </h2>
          <p className="mb-[18px] text-sm text-[#5a4a7a]">
            {result.text}
            {result.win &&
              `  •  +${result.coins} 🪙${result.daily ? " (Daily 2x)" : ""}`}
            {result.newBest && "  •  New best ✨"}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              className="btn btn-ghost-dark"
              onClick={onHome}
            >
              Games
            </button>
            <button type="button" className="btn btn-gold" onClick={onAgain}>
              Play Again
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

export function BonusModal({
  bonus,
  onClaim,
}: {
  bonus: Bonus | null;
  onClaim: () => void;
}) {
  return (
    <Dialog open={!!bonus} label="Daily bonus" className="z-[80]">
      {bonus && (
        <div className={cx(rewardCard, "py-[26px]")}>
          <div aria-hidden className="animate-float text-[54px]">
            🎁
          </div>
          <h2 className="my-1 font-game text-[30px] font-bold">Daily Bonus</h2>
          <p className="mb-[18px] text-sm text-[#5a4a7a]">
            Day {bonus.streak} streak 🔥 • +{bonus.amt} coins
          </p>
          <button type="button" className="btn btn-gold" onClick={onClaim}>
            Claim 🪙
          </button>
        </div>
      )}
    </Dialog>
  );
}

const redeemSchema = z.object({ code: z.string().trim().min(1, "Code daalo") });

export function RedeemModal({
  open,
  onClose,
  onRedeem,
}: {
  open: boolean;
  onClose: () => void;
  onRedeem: (code: string) => Promise<string | null>;
}) {
  const form = useForm({
    resolver: zodResolver(redeemSchema),
    defaultValues: { code: "" },
  });
  useEffect(() => {
    if (open) form.reset();
  }, [open, form]);

  const submit = form.handleSubmit(async ({ code }) => {
    const error = await onRedeem(code.toUpperCase());
    if (error) {
      form.setError("code", { message: error });
      sfx("bad");
    }
  });

  return (
    <Dialog open={open} onClose={onClose} label="Redeem code">
      <form onSubmit={submit} noValidate className={sheetCard}>
        <h2 className="mb-1 font-game text-2xl font-semibold">
          🎁 Redeem Code
        </h2>
        <p className="mb-3 text-xs text-[#5a4a7a]">
          Gift code daalo aur rewards pao
        </p>
        <Controller
          control={form.control}
          name="code"
          render={({ field, fieldState }) => (
            <Field
              label="Enter code"
              autoFocus
              autoCapitalize="characters"
              value={field.value}
              onChange={field.onChange}
              isInvalid={!!fieldState.error}
            />
          )}
        />
        <div role="alert" className="my-1.5 min-h-4 text-xs text-[#c0123f]">
          {form.formState.errors.code?.message}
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
            {form.formState.isSubmitting ? "Checking..." : "Redeem"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
