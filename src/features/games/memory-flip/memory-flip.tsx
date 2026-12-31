"use client";

import { useEffect, useRef, useState } from "react";
import { sfx } from "@/features/profile/sound";
import { vibrate } from "@/features/profile/store";
import { fmtDuration } from "@/lib/random";
import { cx } from "@/utils/cx";
import { type Fx, FxLayer } from "../engine/fx-layer";
import { boardSize, Controls, type GameProps, Stats, Tip } from "../shared";
import { newDeck } from "./logic";

/** The second card has turned far enough to be read. */
const REVEAL_MS = 330;
const MISS_MS = 750;

export default function MemoryFlip({ onFinish, restart }: GameProps) {
  const [deck] = useState(newDeck);
  const [open, setOpen] = useState<number[]>([]);
  const [done, setDone] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [sec, setSec] = useState(0);
  const [running, setRunning] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const fx = useRef<Fx>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const finished = done.length === deck.length;

  useEffect(() => {
    if (!running || finished) return;
    const timer = setInterval(() => {
      if (!document.hidden) setSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [running, finished]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const later = (ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms));
  };

  const sparkle = (i: number) => {
    const card = board.current?.children[i] as HTMLElement | undefined;
    if (!card || !board.current) return;
    fx.current?.burst({
      x: board.current.offsetLeft + card.offsetLeft + card.offsetWidth / 2,
      y: board.current.offsetTop + card.offsetTop + card.offsetHeight / 2,
      count: 14,
      colors: ["#e6c068", "#fff8ea", "#f9e5a8"],
      shape: "shard",
      speed: card.offsetWidth * 3.2,
      gravity: card.offsetWidth * 5,
      drag: 1.5,
      size: 5,
      life: 0.7,
    });
  };

  const flip = (i: number) => {
    if (open.length === 2 || open.includes(i) || done.includes(i)) return;
    setRunning(true);
    if (open.length === 0) return setOpen([i]);
    const first = open[0];
    const m = moves + 1;
    setMoves(m);
    if (deck[first] !== deck[i]) {
      setOpen([first, i]);
      later(MISS_MS, () => setOpen([]));
      return;
    }
    const next = [...done, first, i];
    setDone(next);
    setOpen([]);
    later(REVEAL_MS, () => {
      sfx("match");
      vibrate(20);
      sparkle(first);
      sparkle(i);
    });
    if (next.length === deck.length)
      onFinish(
        true,
        "Perfect Match! 🃏",
        `${m} moves • ${fmtDuration(sec)}`,
        m,
      );
  };

  return (
    <>
      <Stats
        items={[
          ["Moves", moves],
          ["Time", fmtDuration(sec)],
          ["Pairs", `${done.length / 2}/8`],
        ]}
      />
      <div className={cx(boardSize, "relative")}>
        <div
          ref={board}
          className="grid grid-cols-4 gap-[clamp(6px,2vw,10px)] [perspective:900px]"
        >
          {deck.map((icon, i) => {
            const matched = done.includes(i);
            const up = matched || open.includes(i);
            return (
              <button
                type="button"
                // biome-ignore lint/suspicious/noArrayIndexKey: the deck order never changes
                key={i}
                aria-label={up ? icon : `Card ${i + 1}`}
                data-ic={icon}
                onClick={() => flip(i)}
                className="aspect-square rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-gold"
              >
                <span className={cx("mcard", up && "flip", matched && "done")}>
                  <span className="mface mback">
                    <span className="text-[clamp(14px,4vw,20px)] text-gold">
                      ◆
                    </span>
                  </span>
                  <span className="mface mfront text-[clamp(26px,8vw,40px)]">
                    {icon}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <FxLayer ref={fx} />
      </div>
      <Tip>Do cards palto — same ho to pair ban jayega</Tip>
      <Controls>
        <button type="button" className="btn btn-gold" onClick={restart}>
          ✦ Restart
        </button>
      </Controls>
    </>
  );
}
