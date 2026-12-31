/* Motion of the gems on the board, in cell units. The rules live in logic.ts. */
import { atRest, type Spring, stepSpring } from "../engine/spring";
import { SIZE } from "./logic";

const GRAVITY = 46;
const BOUNCE = 0.2;
/** Impacts slower than this just stop. */
const SOFT = 5;
const SWAP = { stiffness: 1100, damping: 58 };
const POP_TIME = 0.2;

export interface Body {
  id: number;
  type: number;
  row: number;
  col: number;
  x: Spring;
  y: Spring;
  /** Position at the previous step, for interpolated drawing. */
  px: number;
  py: number;
  /** Height change on impact: 0 at rest, positive when flattened. */
  squash: Spring;
  /** fall: gravity; spring: swaps; held: follows the pointer. */
  mode: "fall" | "spring" | "held";
  /** Seconds since it was matched, or -1. */
  popped: number;
}

export const makeBody = (
  id: number,
  type: number,
  row: number,
  col: number,
  from: number,
): Body => ({
  id,
  type,
  row,
  col,
  x: { x: col, v: 0 },
  y: { x: from, v: 0 },
  px: col,
  py: from,
  squash: { x: 0, v: 0 },
  mode: "fall",
  popped: -1,
});

export const bodyAtRest = (b: Body) =>
  b.mode !== "held" &&
  b.popped < 0 &&
  atRest(b.x, b.col, 0.01) &&
  atRest(b.y, b.row, 0.01);

/** Whether a matched gem has finished shrinking. */
export const isGone = (b: Body) => b.popped >= POP_TIME;
export const popProgress = (b: Body) =>
  Math.max(0, Math.min(1, b.popped / POP_TIME));

/** Advances every gem; `onLand` reports impacts with their speed. */
export function stepBodies(
  bodies: Body[],
  dt: number,
  onLand?: (b: Body, speed: number) => void,
) {
  // bottom rows first, so each gem rests on one that has already moved
  bodies.sort((a, b) => b.y.x - a.y.x);
  const top = new Array<Body | undefined>(SIZE);
  for (const b of bodies) {
    b.px = b.x.x;
    b.py = b.y.x;
    stepSpring(b.squash, 0, 620, 22, dt);
    if (b.popped >= 0) {
      b.popped += dt;
      continue;
    }
    if (b.mode === "held") continue;
    stepSpring(b.x, b.col, SWAP.stiffness, SWAP.damping, dt);
    if (b.mode === "spring") {
      stepSpring(b.y, b.row, SWAP.stiffness, SWAP.damping, dt);
      continue;
    }
    const below = top[b.col];
    top[b.col] = b;
    if (b.y.x === b.row && b.y.v === 0) continue;
    b.y.v += GRAVITY * dt;
    b.y.x += b.y.v * dt;
    const onGem = below !== undefined && below.y.x - 1 < b.row;
    const floor = onGem ? below.y.x - 1 : b.row;
    if (b.y.x < floor) continue;
    const speed = b.y.v - (onGem ? below.y.v : 0);
    b.y.x = floor;
    if (speed > SOFT) {
      b.squash.v += Math.min(speed, 16) * 0.28;
      onLand?.(b, speed);
      b.y.v = -speed * BOUNCE;
    } else {
      b.y.v = onGem ? Math.max(0, below.y.v) : 0;
    }
  }
}
