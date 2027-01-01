import { memo, useState } from "react";
import { useProfile } from "@/features/profile/store";
import { cx } from "@/utils/cx";
import { APP_NAME } from "./app-bar";

export function Splash({ gone }: { gone: boolean }) {
  return (
    <div
      className={cx(
        "fixed inset-0 z-[200] flex flex-col items-center justify-center gap-3.5 bg-[radial-gradient(circle_at_50%_40%,#4b23b5,#0c0627_70%)] transition-all duration-500",
        gone && "invisible opacity-0",
      )}
    >
      <div
        aria-hidden
        className="flex h-24 w-24 animate-float items-center justify-center rounded-[28px] border-[3px] border-[#f5c842] bg-gradient-to-br from-[#7b46ff] to-[#3a17a0] text-[52px] shadow-[0_0_40px_rgba(230,192,104,.4)]"
      >
        🏰
      </div>
      <p className="gold-text text-[40px]">{APP_NAME}</p>
      <div className="h-2.5 w-[200px] overflow-hidden rounded-md border-2 border-[#f5c842]/60 bg-white/10">
        <i className="block h-full w-0 animate-load bg-gradient-to-r from-[#38d9f5] via-[#7b46ff] to-[#ff5a8a]" />
      </div>
      <small className="text-[11px] uppercase tracking-[3px] opacity-60">
        Loading games
      </small>
    </div>
  );
}

const many = <T,>(length: number, make: (i: number) => T) =>
  Array.from({ length }, (_, i) => make(i));

/** Floating bubbles and twinkling sparkles behind everything; none with low effects. */
export const Background = memo(function Background() {
  const low = useProfile().state.fx === "low";
  const [bubbles] = useState(() =>
    many(10, (id) => ({
      id,
      size: 20 + Math.random() * 70,
      left: Math.random() * 100,
      seconds: 14 + Math.random() * 16,
      delay: -Math.random() * 25,
    })),
  );
  const [sparks] = useState(() =>
    many(18, (id) => ({
      id,
      left: Math.random() * 100,
      top: Math.random() * 100,
      size: 8 + Math.random() * 14,
      delay: Math.random() * 4,
      seconds: 3 + Math.random() * 3,
    })),
  );
  if (low) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {bubbles.map((b) => (
        <div
          key={b.id}
          className="bubble absolute -bottom-[120px] rounded-full"
          style={{
            width: b.size,
            height: b.size,
            left: `${b.left}vw`,
            animationDuration: `${b.seconds}s`,
            animationDelay: `${b.delay}s`,
          }}
        />
      ))}
      {sparks.map((s) => (
        <div
          key={s.id}
          className="spark absolute text-gold"
          style={{
            left: `${s.left}vw`,
            top: `${s.top}vh`,
            fontSize: s.size,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.seconds}s`,
          }}
        >
          ✦
        </div>
      ))}
    </div>
  );
});

const CONFETTI_EMOJI = ["⭐", "🎉", "✨", "🎈", "🪙", "💛"];

/** Emoji rain on a win. Remount (new key) to replay. */
export function Rain() {
  const [items] = useState(() =>
    many(34, (id) => ({
      id,
      emoji: CONFETTI_EMOJI[id % CONFETTI_EMOJI.length],
      left: Math.random() * 100,
      size: 16 + Math.random() * 18,
      seconds: 2.2 + Math.random() * 2,
      delay: Math.random() * 0.8,
    })),
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[75]">
      {items.map((x) => (
        <div
          key={x.id}
          className="fall absolute -top-10"
          style={{
            left: `${x.left}vw`,
            fontSize: x.size,
            animationDuration: `${x.seconds}s`,
            animationDelay: `${x.delay}s`,
          }}
        >
          {x.emoji}
        </div>
      ))}
    </div>
  );
}
