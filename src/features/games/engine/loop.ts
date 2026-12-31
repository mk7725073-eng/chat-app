import { reportFrame } from "./quality";

/** Physics always advances in steps of this size, whatever the display's frame rate. */
export const STEP = 1 / 120;
/** Longest real time one frame may simulate; a hidden tab resumes where it stopped. */
const MAX_FRAME = 0.1;

/** Runs `step` for the whole steps in `acc + dt` and returns the remainder. */
export function advance(acc: number, dt: number, step: (dt: number) => void) {
  let rest = acc + Math.min(dt, MAX_FRAME);
  // the epsilon keeps rounding from dropping a step
  while (rest >= STEP - 1e-9) {
    step(STEP);
    rest -= STEP;
  }
  return Math.max(0, rest);
}

/**
 * Fixed-step simulation with interpolated drawing. `draw` gets the fraction of a
 * step left over and returns whether anything still moves; when nothing does the
 * loop sleeps until `wake()`.
 */
export class GameLoop {
  private raf = 0;
  private last = 0;
  private acc = 0;
  private stopped = false;

  constructor(
    private step: (dt: number) => void,
    private draw: (alpha: number) => boolean,
  ) {}

  wake() {
    if (this.raf || this.stopped) return;
    this.last = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private frame = (now: number) => {
    const dt = this.last ? (now - this.last) / 1000 : STEP;
    if (this.last) reportFrame(dt);
    this.last = now;
    this.acc = advance(this.acc, dt, this.step);
    const moving = this.draw(this.acc / STEP);
    this.raf = moving && !this.stopped ? requestAnimationFrame(this.frame) : 0;
  };
}
