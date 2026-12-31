import { useState } from "react";
import { music } from "@/features/profile/sound";
import { profile, useProfile } from "@/features/profile/store";
import { cx } from "@/utils/cx";
import { APP_NAME } from "../app-bar";

function Row({
  icon,
  tone,
  title,
  sub,
  children,
}: {
  icon: string;
  tone: string;
  title: string;
  sub: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 border-b border-gold/15 px-4 py-3.5 last:border-b-0">
      <span
        aria-hidden
        className={cx(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[22px]",
          tone,
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-sm">{title}</b>
        <small className="text-xs opacity-70">{sub}</small>
      </span>
      {children}
    </li>
  );
}

function Toggle({
  label,
  on,
  onToggle,
}: {
  label: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={onToggle}
      className={cx(
        "relative h-7 w-12 shrink-0 rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-gold",
        on ? "bg-gold-2" : "bg-white/20",
      )}
    >
      <span
        className={cx(
          "absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white transition-all",
          on ? "left-[23px]" : "left-[3px]",
        )}
      />
    </button>
  );
}

const outline =
  "rounded-full border px-3.5 py-1.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-gold";

export function SettingsScreen({ onRedeem }: { onRedeem: () => void }) {
  const { state: p } = useProfile();
  const [reset, setReset] = useState<"idle" | "confirm" | "done">("idle");
  const doReset = () => {
    if (reset !== "confirm") {
      setReset("confirm");
      setTimeout(() => setReset((r) => (r === "confirm" ? "idle" : r)), 3000);
      return;
    }
    profile.reset();
    setReset("done");
  };
  const flip = (key: "music" | "snd" | "vib") =>
    profile.update((d) => {
      d[key] = !d[key];
    });

  return (
    <section className="animate-fade-up">
      <h1 className="gold-text title-shadow mt-4 text-[clamp(28px,7.5vw,42px)]">
        Settings
      </h1>
      <ul className="mt-[18px] overflow-hidden rounded-[20px] border border-gold/30 bg-white/5">
        <Row icon="🎵" tone="bg-[#5b3fa8]" title="Music" sub="Background music">
          <Toggle
            label="Music"
            on={p.music}
            onToggle={() => {
              flip("music");
              profile.get().music ? music.start() : music.stop();
            }}
          />
        </Row>
        <Row
          icon="🔊"
          tone="bg-[#5228c4]"
          title="Sound effects"
          sub="Taps, match aur win sounds"
        >
          <Toggle
            label="Sound effects"
            on={p.snd}
            onToggle={() => flip("snd")}
          />
        </Row>
        <Row
          icon="📳"
          tone="bg-[#1d6fb8]"
          title="Vibration"
          sub="Phone vibrate on actions"
        >
          <Toggle label="Vibration" on={p.vib} onToggle={() => flip("vib")} />
        </Row>
        <Row
          icon="✨"
          tone="bg-[#8b3fd1]"
          title="Effects"
          sub="Auto: dheeme phone par kam"
        >
          <span className="flex gap-1">
            {(["auto", "high", "low"] as const).map((fx) => (
              <button
                type="button"
                key={fx}
                aria-pressed={p.fx === fx}
                onClick={() =>
                  profile.update((d) => {
                    d.fx = fx;
                  })
                }
                className={cx(
                  outline,
                  "border-gold/60 px-2.5 capitalize text-gold",
                  p.fx === fx && "bg-gold/25",
                )}
              >
                {fx}
              </button>
            ))}
          </span>
        </Row>
        <Row
          icon="🎁"
          tone="bg-[#0f7d66]"
          title="Redeem code"
          sub="Gift code se free coins"
        >
          <button
            type="button"
            onClick={onRedeem}
            className={cx(outline, "border-gold text-gold")}
          >
            Redeem
          </button>
        </Row>
        <Row
          icon="🗑️"
          tone="bg-gold-2"
          title="Reset progress"
          sub="Coins, level aur scores"
        >
          <button
            type="button"
            onClick={doReset}
            className={cx(outline, "border-[#ff8fa8] text-[#ff8fa8]")}
          >
            {reset === "confirm"
              ? "Sure? Tap again"
              : reset === "done"
                ? "Done ✓"
                : "Reset"}
          </button>
        </Row>
      </ul>
      <p className="mt-[18px] text-center text-[11px] opacity-45">
        {APP_NAME} • v3.0
      </p>
    </section>
  );
}
