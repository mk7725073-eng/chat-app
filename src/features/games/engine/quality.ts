import { profile } from "@/features/profile/store";

export interface Quality {
  /** Multiplier for particle counts. */
  particles: number;
  maxDpr: number;
}

const HIGH: Quality = { particles: 1, maxDpr: 2 };
const LOW: Quality = { particles: 0.3, maxDpr: 1.5 };

const SLOW_FRAME = 1 / 42;
const SAMPLE = 90;

let degraded = false;
let frames = 0;
let total = 0;
let motionQuery: MediaQueryList | undefined;

/** The player's choice wins; Auto follows the system setting and measured speed. */
export function quality(): Quality {
  const { fx } = profile.get();
  if (fx === "high") return HIGH;
  if (fx === "low" || degraded) return LOW;
  motionQuery ??= window.matchMedia("(prefers-reduced-motion: reduce)");
  return motionQuery.matches ? LOW : HIGH;
}

/** Fed by every loop: about 1.5s of slow frames drops Auto to the light effects. */
export function reportFrame(seconds: number) {
  if (degraded || seconds > 0.09) return;
  total += seconds;
  if (++frames < SAMPLE) return;
  degraded = total / frames > SLOW_FRAME;
  frames = 0;
  total = 0;
}
