"use client";

import { useEffect, useRef, useState } from "react";
import { sfx } from "@/features/profile/sound";
import { vibrate } from "@/features/profile/store";
import { rnd } from "@/lib/random";
import { cx } from "@/utils/cx";
import { boardSize, Controls, type GameProps, Stats, Tip } from "../shared";
import { BoardView, type Cell } from "./board-view";
import {
  collapse,
  findMatches,
  hasMoves,
  initialGrid,
  MOVES,
  SIZE,
  swapIn,
  TARGET,
  TYPES,
} from "./logic";

const ARROWS: Record<string, Cell> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

const inside = (r: number, c: number) =>
  r >= 0 && r < SIZE && c >= 0 && c < SIZE;

export default function MatchBlast({ onFinish, restart, toast }: GameProps) {
  const [grid] = useState(initialGrid);
  const [score, setScore] = useState(0);
  const [moves, setMoves] = useState(MOVES);
  const state = useRef({ busy: true, alive: true, score: 0, moves: MOVES });
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<BoardView>(null);
  const down = useRef<{
    pointer: number;
    cell: Cell;
    x: number;
    y: number;
    size: number;
    moved: boolean;
  } | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: one board per mount
  useEffect(() => {
    if (!canvas.current) return;
    const s = state.current;
    const v = new BoardView(canvas.current);
    view.current = v;
    s.alive = true;
    s.busy = true;
    v.sync(grid, "fall");
    v.settled().then(() => {
      s.busy = false;
    });
    return () => {
      s.alive = false;
      v.destroy();
      view.current = null;
    };
  }, []);

  async function resolve(v: BoardView) {
    const s = state.current;
    for (let combo = 1; s.alive; combo++) {
      const found = findMatches(grid);
      if (!found.size) return;
      const gain = found.size * 10 * combo;
      s.score += gain;
      setScore(s.score);
      const cells = [...found].map((k) => k.split(",").map(Number) as Cell);
      const mean = (i: 0 | 1) =>
        cells.reduce((sum, cell) => sum + cell[i], 0) / cells.length;
      v.label(`+${gain}${combo > 1 ? ` x${combo}` : ""}`, mean(0), mean(1));
      if (combo >= 3)
        toast(combo >= 4 ? "💥 Amazing combo!" : "✨ Great combo!");
      sfx("match");
      vibrate(12);
      await v.pop(cells, combo);
      if (!s.alive) return;
      for (const [r, c] of cells) grid[r][c] = null;
      collapse(grid);
      v.sync(grid, "fall");
      await v.settled();
    }
  }

  async function trySwap(r1: number, c1: number, r2: number, c2: number) {
    const s = state.current;
    const v = view.current;
    if (!v) return;
    if (s.busy || s.moves <= 0 || !inside(r2, c2)) return v.release();
    s.busy = true;
    swapIn(grid, r1, c1, r2, c2);
    v.sync(grid, "spring");
    await v.settled();
    if (!s.alive) return;
    if (!findMatches(grid).size) {
      swapIn(grid, r1, c1, r2, c2);
      v.sync(grid, "spring");
      await v.settled();
      s.busy = false;
      return;
    }
    s.moves--;
    setMoves(s.moves);
    await resolve(v);
    if (!s.alive) return;
    if (s.score >= TARGET) {
      s.alive = false;
      return onFinish(
        true,
        "Blast! 💥",
        `${s.score} points with ${s.moves} moves left`,
        s.score,
      );
    }
    if (s.moves <= 0) {
      s.alive = false;
      return onFinish(
        false,
        "Out of moves",
        `${s.score} / ${TARGET} points`,
        s.score,
      );
    }
    if (!hasMoves(grid)) {
      do {
        for (const row of grid)
          for (const gem of row) if (gem) gem.t = rnd(TYPES);
      } while (findMatches(grid).size || !hasMoves(grid));
      v.label("Shuffle!", 3, 3);
      v.sync(grid, "spring");
      await v.settled();
    }
    s.busy = false;
  }

  const select = (cell: Cell | null) => {
    if (!view.current) return;
    view.current.selected = cell;
    view.current.wake();
  };

  /** Picks a gem, or swaps when its neighbour is already picked. */
  const choose = ([r, c]: Cell) => {
    if (state.current.busy) return;
    const sel = view.current?.selected;
    if (!sel) return select([r, c]);
    const distance = Math.abs(sel[0] - r) + Math.abs(sel[1] - c);
    select(distance > 1 ? [r, c] : null);
    if (distance === 1) trySwap(sel[0], sel[1], r, c);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // a second finger does not take over
    if (down.current) return;
    const b = e.currentTarget.getBoundingClientRect();
    const size = b.width / SIZE;
    const c = Math.floor((e.clientX - b.left) / size);
    const r = Math.floor((e.clientY - b.top) / size);
    if (view.current) view.current.cursor = null;
    if (!inside(r, c)) return;
    if (e.isTrusted) e.currentTarget.setPointerCapture(e.pointerId);
    down.current = {
      pointer: e.pointerId,
      cell: [r, c],
      x: e.clientX,
      y: e.clientY,
      size,
      moved: false,
    };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = down.current;
    if (!d || e.pointerId !== d.pointer) return;
    if (state.current.busy || state.current.moves <= 0) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    select(null);
    view.current?.drag(d.cell, dy / d.size, dx / d.size);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = down.current;
    if (!d || e.pointerId !== d.pointer) return;
    down.current = null;
    const [r, c] = d.cell;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > Math.min(18, d.size * 0.35)) {
      select(null);
      if (Math.abs(dx) > Math.abs(dy)) trySwap(r, c, r, c + Math.sign(dx));
      else trySwap(r, c, r + Math.sign(dy), c);
      return;
    }
    view.current?.release();
    choose(d.cell);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const v = view.current;
    if (!v) return;
    const arrow = ARROWS[e.key];
    if (!arrow && e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (!v.cursor) v.cursor = [3, 3];
    else if (!arrow) choose(v.cursor);
    else {
      const [r, c] = [v.cursor[0] + arrow[0], v.cursor[1] + arrow[1]];
      if (inside(r, c)) {
        v.cursor = [r, c];
        if (v.selected) choose(v.cursor);
      }
    }
    v.wake();
  };

  return (
    <>
      <Stats
        items={[
          ["Score", score],
          ["Moves", moves],
          ["Target", TARGET],
        ]}
      />
      <div
        className={cx(
          boardSize,
          "gold-frame aspect-square rounded-[18px] p-[5px]",
        )}
      >
        {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: a game board handles its own keys */}
        <canvas
          ref={canvas}
          data-testid="crush-board"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: the board is played with the keyboard
          tabIndex={0}
          role="application"
          aria-label="Match Blast board"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={(e) => {
            if (e.pointerId !== down.current?.pointer) return;
            down.current = null;
            view.current?.release();
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            if (!view.current) return;
            view.current.cursor = null;
            view.current.wake();
          }}
          className="block h-full w-full cursor-pointer touch-none select-none rounded-[14px] outline-none"
        />
      </div>
      <Tip>
        Ek tile par tap karo, phir bagal wali par — ya seedha swipe karo
      </Tip>
      <Controls>
        <button type="button" className="btn btn-gold" onClick={restart}>
          ✦ Restart
        </button>
      </Controls>
    </>
  );
}
