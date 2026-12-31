import { type Ref, useEffect, useImperativeHandle, useRef } from "react";
import { cx } from "@/utils/cx";
import { GameLoop } from "./loop";
import { type Burst, Particles } from "./particles";
import { quality } from "./quality";
import { fitCanvas, scaleOf } from "./surface";

export interface Fx {
  /** Positions are CSS pixels from the layer's top left. */
  burst: (b: Burst) => void;
}

/** Transparent particle canvas laid over a DOM board. Costs nothing while empty. */
export function FxLayer({
  ref,
  className,
}: {
  ref: Ref<Fx>;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fire = useRef<(b: Burst) => void>(undefined);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const particles = new Particles();
    const loop = new GameLoop(
      (dt) => particles.step(dt),
      () => {
        const s = scaleOf(el);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, el.width, el.height);
        ctx.setTransform(s, 0, 0, s, 0, 0);
        particles.draw(ctx);
        return particles.count > 0;
      },
    );
    fire.current = (b) => {
      fitCanvas(el);
      particles.burst({
        ...b,
        count: Math.ceil(b.count * quality().particles),
      });
      loop.wake();
    };
    return () => {
      loop.stop();
      fire.current = undefined;
    };
  }, []);

  useImperativeHandle(ref, () => ({ burst: (b) => fire.current?.(b) }), []);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      className={cx(
        "pointer-events-none absolute inset-0 h-full w-full",
        className,
      )}
    />
  );
}
