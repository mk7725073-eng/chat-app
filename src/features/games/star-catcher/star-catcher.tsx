"use client";

import { useEffect, useRef, useState } from "react";
import { sfx } from "@/features/profile/sound";
import { vibrate } from "@/features/profile/store";
import { sleep } from "@/lib/random";
import { GameLoop } from "../engine/loop";
import { Controls, type GameProps, notForGame, Stats, Tip } from "../shared";
import { CatchScene } from "./scene";
import { CatchSim, GOAL, LIVES, TIME, WORLD } from "./sim";

export default function StarCatcher({ onFinish, restart }: GameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [left, setLeft] = useState(TIME);
  const [phase, setPhase] = useState<"ready" | "count" | "play">("ready");
  const [count, setCount] = useState<string | null>(null);
  const finish = useRef(onFinish);
  finish.current = onFinish;

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let mode: "ready" | "count" | "play" | "over" = "ready";
    let alive = true;
    let shown = TIME;

    const sim = new CatchSim((e) => {
      if (e.type === "rim") return scene.spark(e.x);
      const { item } = e;
      if (e.type === "ground") {
        scene.dust(item);
      } else if (e.type === "catch") {
        scene.caught(item);
        setScore(sim.score);
        sfx("tap");
      } else {
        scene.boom(item);
        setLives(sim.lives);
        sfx("bad");
        vibrate(60);
      }
    });

    const end = () => {
      mode = "over";
      const win = sim.score >= GOAL;
      finish.current(
        win,
        win ? "Super Catch! ⭐" : sim.lives <= 0 ? "Out of lives" : "Time up",
        `${sim.score} / ${GOAL} points`,
        sim.score,
      );
    };

    const loop = new GameLoop(
      (dt) => {
        scene.step(dt);
        if (mode !== "play") return;
        sim.step(dt);
        if (sim.left !== shown) {
          shown = sim.left;
          setLeft(shown);
          if (shown <= 5 && shown > 0) sfx("tick");
        }
        if (sim.over) end();
      },
      (alpha) => {
        scene.draw(mode === "play" ? alpha : 1);
        return mode === "play" || mode === "count" || scene.busy;
      },
    );
    const scene = new CatchScene(el, sim);

    const begin = async () => {
      if (mode !== "ready") return;
      mode = "count";
      setPhase("count");
      loop.wake();
      for (const n of ["3", "2", "1", "GO!"]) {
        setCount(n);
        sfx(n === "GO!" ? "go" : "tick");
        await sleep(650);
        // nobody is watching: wait with the next number
        while (alive && document.hidden) await sleep(200);
        if (!alive) return;
      }
      setCount(null);
      setPhase("play");
      mode = "play";
      loop.wake();
    };

    /** The finger on the board; a second one does not pull the basket away. */
    let finger: number | null = null;
    const aim = (e: PointerEvent) => {
      if (finger !== null && finger !== e.pointerId) return;
      const left = el.getBoundingClientRect().left + el.clientLeft;
      sim.aim(((e.clientX - left) / el.clientWidth) * WORLD.w);
    };
    const onDown = (e: PointerEvent) => {
      // keeps following a finger that slides off the board
      if (e.isTrusted) el.setPointerCapture(e.pointerId);
      finger ??= e.pointerId;
      aim(e);
      begin();
    };
    const onUp = (e: PointerEvent) => {
      if (finger === e.pointerId) finger = null;
    };
    const onKey = (e: KeyboardEvent) => {
      const side =
        e.key === "ArrowLeft"
          ? "left"
          : e.key === "ArrowRight"
            ? "right"
            : null;
      if (!side) return;
      if (e.type === "keyup") {
        sim.keys[side] = false;
        return;
      }
      if (notForGame(e)) return;
      e.preventDefault();
      sim.keys[side] = true;
      begin();
    };
    // the keyup goes to another window
    const onBlur = () => {
      sim.keys.left = false;
      sim.keys.right = false;
    };
    const observer = new ResizeObserver(() => loop.wake());
    observer.observe(el);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", aim);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("keydown", onKey);
    document.addEventListener("keyup", onKey);
    return () => {
      alive = false;
      loop.stop();
      observer.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", aim);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("keyup", onKey);
    };
  }, []);

  const remaining = Math.max(0, lives);
  return (
    <>
      <Stats
        items={[
          ["Score", score],
          [
            "Lives",
            <span key="lives" role="img" aria-label={`${remaining} of 3 lives`}>
              {"❤️".repeat(remaining) + "🖤".repeat(3 - remaining)}
            </span>,
          ],
          ["Time", left],
        ]}
      />
      <div className="relative mx-auto w-[min(100%,400px,calc((100dvh-250px)*.75))] min-w-[min(100%,240px)] [container-type:inline-size] landscape-short:w-[calc((100dvh-80px)*.75)] landscape-short:min-w-0">
        <canvas
          ref={canvas}
          data-testid="catch-canvas"
          className="block aspect-[3/4] w-full cursor-pointer touch-none select-none rounded-[18px] border-[3px] border-[#f5c842] bg-night shadow-[0_14px_40px_rgba(0,0,0,.5)]"
        />
        {phase === "ready" && (
          <div className="pointer-events-none absolute inset-[3px] flex flex-col items-center justify-center gap-[2cqw] rounded-[15px] bg-black/45">
            <p className="font-game text-[8cqw] font-bold text-gold">
              Tap to Start
            </p>
            <p className="text-[3.5cqw] text-cream">
              ⭐ 20 • 🎁 30 • 🍒 15 • 🍎 10 • 🪙 5
            </p>
          </div>
        )}
        {count && (
          <div
            key={count}
            className="countdown pointer-events-none absolute inset-0 z-[6] flex items-center justify-center font-game text-[90px] font-bold text-gold [text-shadow:0_4px_20px_rgba(0,0,0,.6)]"
          >
            {count}
          </div>
        )}
      </div>
      <Tip>Ungli / mouse se tokri hilao • 💣 bomb se bacho • Target {GOAL}</Tip>
      <Controls>
        <button type="button" className="btn btn-gold" onClick={restart}>
          ✦ Restart
        </button>
      </Controls>
    </>
  );
}
