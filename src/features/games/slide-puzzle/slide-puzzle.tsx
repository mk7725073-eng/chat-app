"use client";

import { useEffect, useRef, useState } from "react";
import { sfx } from "@/features/profile/sound";
import { vibrate } from "@/features/profile/store";
import { fmtDuration } from "@/lib/random";
import { cx } from "@/utils/cx";
import { type Fx, FxLayer } from "../engine/fx-layer";
import { CONFETTI } from "../engine/palette";
import { Controls, type GameProps, notForGame, Stats, Tip } from "../shared";
import { ART } from "./art";
import { isSolved, neighbors, shuffled, tileForKey } from "./logic";

/** Pixels per millisecond that count as a flick. */
const FLICK = 0.35;

interface Drag {
  pointer: number;
  cell: number;
  el: HTMLElement;
  x: number;
  y: number;
  time: number;
  /** Board cell size in pixels. */
  size: number;
  /** Direction towards the gap, or null when the tile cannot move. */
  dir: [number, number] | null;
  moved: boolean;
}

const place = (i: number, N: number, dx = 0, dy = 0) =>
  `translate3d(calc(${(i % N) * 100}% + ${dx}px), calc(${Math.floor(i / N) * 100}% + ${dy}px), 0)`;

export default function SlidePuzzle({
  onFinish,
  restart,
  size: N,
  setSize,
}: GameProps) {
  const [tiles, setTiles] = useState(() => shuffled(N));
  const [moves, setMoves] = useState(0);
  const [sec, setSec] = useState(0);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [hints, setHints] = useState(false);
  const drag = useRef<Drag | null>(null);
  const swallowClick = useRef(false);
  const board = useRef<HTMLDivElement>(null);
  const fx = useRef<Fx>(null);

  useEffect(() => {
    if (!running || done) return;
    const timer = setInterval(() => {
      if (!document.hidden) setSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [running, done]);

  const reset = () => {
    setTiles(shuffled(N));
    setMoves(0);
    setSec(0);
    setRunning(false);
  };

  const celebrate = () => {
    const w = board.current?.clientWidth ?? 0;
    for (const x of [0.2, 0.5, 0.8]) {
      fx.current?.burst({
        x: w * x,
        y: w * 0.55,
        count: 26,
        colors: CONFETTI,
        shape: "shard",
        speed: w * 1.3,
        spread: 1.6,
        gravity: w * 2,
        drag: 0.8,
        size: 7,
        life: 1.1,
      });
    }
  };

  const move = (i: number) => {
    const gap = tiles.indexOf(N * N);
    if (done || !neighbors(gap, N).includes(i)) return;
    const next = [...tiles];
    [next[gap], next[i]] = [next[i], next[gap]];
    setTiles(next);
    setRunning(true);
    const m = moves + 1;
    setMoves(m);
    sfx("tap");
    vibrate(8);
    if (isSolved(next)) {
      setDone(true);
      setTimeout(celebrate, 200);
      onFinish(true, "Brilliant! 🧩", `${m} moves • ${fmtDuration(sec)}`, m);
    }
  };
  const moveByKey = (key: string) => {
    const i = tileForKey(tiles, N, key);
    if (i < 0) return false;
    move(i);
    return true;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const el = (e.target as Element).closest<HTMLElement>("[data-cell]");
    // a second finger does not take over
    if (!el || !board.current || done || drag.current) return;
    const cell = Number(el.dataset.cell);
    const gap = tiles.indexOf(N * N);
    drag.current = {
      pointer: e.pointerId,
      cell,
      el,
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      size: board.current.clientWidth / N,
      dir: neighbors(gap, N).includes(cell)
        ? [(gap % N) - (cell % N), Math.floor(gap / N) - Math.floor(cell / N)]
        : null,
      moved: false,
    };
  };

  /** How far the tile has been pulled towards the gap, 0 to one cell. */
  const pulled = (d: Drag, e: PointerEvent) =>
    d.dir
      ? Math.max(
          0,
          Math.min(
            d.size,
            (e.clientX - d.x) * d.dir[0] + (e.clientY - d.y) * d.dir[1],
          ),
        )
      : 0;

  // listeners see the latest state, so they are re-bound on every render
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!notForGame(e) && moveByKey(e.key)) e.preventDefault();
    };
    const onMove = (e: PointerEvent) => {
      const d = drag.current;
      if (!d?.dir || e.pointerId !== d.pointer) return;
      const by = pulled(d, e);
      if (!d.moved && by < 4) return;
      d.moved = true;
      d.el.style.transition = "none";
      d.el.style.transform = place(d.cell, N, by * d.dir[0], by * d.dir[1]);
    };
    /** The browser may add a click to the end of a drag: that is no second move. */
    const ignoreClick = () => {
      swallowClick.current = true;
      setTimeout(() => {
        swallowClick.current = false;
      });
    };
    const onUp = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointer) return;
      drag.current = null;
      if (d.moved) {
        const by = pulled(d, e);
        ignoreClick();
        d.el.style.transition = "";
        if (
          e.type === "pointerup" &&
          (by > d.size * 0.35 || by / (performance.now() - d.time) > FLICK)
        )
          move(d.cell);
        else d.el.style.transform = place(d.cell, N);
        return;
      }
      // a swipe anywhere moves whichever tile can go that way
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (e.type !== "pointerup" || Math.max(Math.abs(dx), Math.abs(dy)) < 30)
        return;
      ignoreClick();
      moveByKey(
        Math.abs(dx) > Math.abs(dy)
          ? dx > 0
            ? "ArrowRight"
            : "ArrowLeft"
          : dy > 0
            ? "ArrowDown"
            : "ArrowUp",
      );
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  });

  const step = 100 / (N - 1);
  return (
    <>
      <Stats
        items={[
          ["Moves", moves],
          ["Time", fmtDuration(sec)],
          ["Size", `${N}×${N}`],
        ]}
      />
      <div className="gold-frame relative mx-auto aspect-square w-[min(100%,380px)] rounded-[20px] p-1.5 landscape-short:w-[min(100%,380px,calc(100dvh-80px))]">
        <div
          ref={board}
          data-testid="puzzle-board"
          onPointerDown={onPointerDown}
          onClickCapture={(e) => {
            if (swallowClick.current) e.stopPropagation();
          }}
          className={cx(
            "relative h-full w-full touch-none overflow-hidden rounded-[15px] bg-[#0b0520]",
            done && "animate-glow",
          )}
        >
          {Array.from({ length: N * N }, (_, k) => k + 1).map((v) => {
            const i = tiles.indexOf(v);
            const isGap = v === N * N;
            const correct = !isGap && v === i + 1;
            return (
              <button
                type="button"
                key={v}
                aria-label={isGap ? "Empty" : `Tile ${v}`}
                data-cell={i}
                onClick={() => !isGap && move(i)}
                className={cx(
                  "tile absolute start-0 top-0 cursor-pointer select-none outline-none",
                  done && "joined",
                  isGap && !done && "opacity-0",
                )}
                style={{
                  width: `${100 / N}%`,
                  height: `${100 / N}%`,
                  transform: place(i, N),
                }}
              >
                <span
                  className={cx("tile-face", correct && !done && "correct")}
                  style={{
                    backgroundImage: `url("${ART}")`,
                    backgroundSize: `${N * 100}% ${N * 100}%`,
                    backgroundPosition: `${((v - 1) % N) * step}% ${Math.floor((v - 1) / N) * step}%`,
                  }}
                >
                  <span
                    className={cx(
                      "absolute top-1 left-1.5 rounded-md bg-black/50 px-1.5 text-[11px] leading-[17px] font-semibold text-white transition-opacity",
                      hints && !isGap ? "opacity-100" : "opacity-0",
                    )}
                  >
                    {v}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <FxLayer ref={fx} />
      </div>
      <div className="mt-3 flex items-center justify-center gap-2.5 text-xs opacity-75">
        {/* biome-ignore lint/performance/noImgElement: an inline SVG data URL */}
        <img
          src={ART}
          alt=""
          className="h-[42px] w-[42px] rounded-lg border border-gold"
        />
        Target design
      </div>
      <Controls>
        <button
          type="button"
          className="btn btn-gold" // after a win the whole round ends, with the result still to come
          onClick={done ? restart : reset}
        >
          ✦ Shuffle
        </button>
        {[3, 4].map((size) => (
          <button
            type="button"
            key={size}
            className={cx("btn btn-ghost", N === size && "on")}
            aria-pressed={N === size}
            onClick={() => setSize(size)}
          >
            {size}×{size}
          </button>
        ))}
        <button
          type="button"
          className={cx("btn btn-ghost", hints && "on")}
          aria-pressed={hints}
          onClick={() => setHints(!hints)}
        >
          Hint
        </button>
      </Controls>
      <Tip>
        Khaali jagah ke bagal wali tile par tap karo, ya swipe / arrow keys use
        karo
      </Tip>
    </>
  );
}
