/* Star Catcher's rules and physics in a fixed 300x400 world. No drawing, no sound. */
import { type Spring, stepSpring } from "../engine/spring";
import type { SpriteName } from "./sprites";

export const WORLD = { w: 300, h: 400 };
export const TIME = 45;
export const GOAL = 300;
export const LIVES = 3;
export const POINTS: [SpriteName, number][] = [
  ["star", 20],
  ["cherry", 15],
  ["gift", 30],
  ["apple", 10],
  ["coin", 5],
];

export const ITEM_SIZE = 27;
export const BASKET_W = 72;
/** An item is caught while its underside is between the rim and the catch floor. */
export const RIM_Y = 356;
const CATCH_FLOOR = 378 + ITEM_SIZE * 0.3;
export const GROUND_Y = 384;
/** Just outside the opening, items knock against the rim. */
const RIM_THICKNESS = 7;

/** How quickly falling items approach their terminal speed (1/s). */
const DRAG = 1.6;
const START_SPEED = 0.6;
const KEY_SPEED = 330;
const KEY_ACCEL = 2600;
/** Boom freezes the world for a moment so the hit reads. */
const HIT_STOP = 0.06;

export interface Item {
  name: SpriteName;
  points: number;
  bad: boolean;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  terminal: number;
  rot: number;
  prot: number;
  spin: number;
  bumped: boolean;
  /** Seconds since touching the ground, or -1 in the air. */
  landed: number;
}

export type SimEvent =
  | { type: "catch" | "boom" | "ground"; item: Item }
  | { type: "rim"; x: number };

/**
 * Terminal speed that covers `distance` in the same time as a constant `speed`
 * would, for an item that starts slower and is pulled up to it by gravity.
 */
export function terminalFor(speed: number, distance: number) {
  const t = distance / speed;
  return (
    distance / (t - ((1 - START_SPEED) * (1 - Math.exp(-DRAG * t))) / DRAG)
  );
}

export class CatchSim {
  score = 0;
  lives = LIVES;
  elapsed = 0;
  over = false;
  items: Item[] = [];
  basket: Spring = { x: WORLD.w / 2, v: 0 };
  basketPrev = WORLD.w / 2;
  tilt: Spring = { x: 0, v: 0 };
  dip: Spring = { x: 0, v: 0 };
  keys = { left: false, right: false };
  private target = WORLD.w / 2;
  private keyV = 0;
  private spawnIn = 0;
  private freeze = 0;

  constructor(
    private emit: (e: SimEvent) => void,
    private random: () => number = Math.random,
  ) {}

  get left() {
    return Math.max(0, TIME - Math.floor(this.elapsed + 1e-6));
  }

  /** Where the pointer wants the basket. */
  aim(x: number) {
    this.target = Math.max(BASKET_W / 2, Math.min(WORLD.w - BASKET_W / 2, x));
  }

  step(dt: number) {
    if (this.over) return;
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.elapsed += dt;
    this.moveBasket(dt);
    this.spawnIn -= dt;
    if (this.spawnIn <= 0) this.spawn();
    for (const item of this.items) this.moveItem(item, dt);
    this.items = this.items.filter(
      (i) => i.landed < 0.5 && i.landed !== Number.POSITIVE_INFINITY,
    );
    if (this.lives <= 0 || this.left <= 0) this.over = true;
  }

  private moveBasket(dt: number) {
    const want = (Number(this.keys.right) - Number(this.keys.left)) * KEY_SPEED;
    const change = KEY_ACCEL * dt;
    this.keyV += Math.max(-change, Math.min(change, want - this.keyV));
    if (this.keyV) {
      const to = this.target + this.keyV * dt;
      this.aim(to);
      // stopped by the wall: turning round starts at once
      if (this.target !== to) this.keyV = 0;
    }
    this.basketPrev = this.basket.x;
    stepSpring(this.basket, this.target, 1500, 76, dt);
    stepSpring(
      this.tilt,
      Math.max(-0.16, Math.min(0.16, this.basket.v * 0.00028)),
      300,
      22,
      dt,
    );
    stepSpring(this.dip, 0, 420, 20, dt);
  }

  private spawn() {
    const progress = 1 - this.left / TIME;
    this.spawnIn = 0.75 - progress * 0.4;
    const bad = this.random() < 0.2 + progress * 0.12;
    const [name, points] = POINTS[Math.floor(this.random() * POINTS.length)];
    const x = ITEM_SIZE / 2 + this.random() * (WORLD.w - ITEM_SIZE);
    const speed = WORLD.h * (0.28 + progress * 0.35 + this.random() * 0.1);
    const terminal = terminalFor(speed, RIM_Y + ITEM_SIZE * 0.7);
    const rot = (this.random() - 0.5) * 0.8;
    this.items.push({
      name: bad ? "bomb" : name,
      points: bad ? 0 : points,
      bad,
      x,
      y: -ITEM_SIZE,
      px: x,
      py: -ITEM_SIZE,
      vx: (this.random() - 0.5) * 26,
      vy: terminal * START_SPEED,
      terminal,
      rot,
      prot: rot,
      spin: (this.random() - 0.5) * 3,
      bumped: false,
      landed: -1,
    });
  }

  private moveItem(i: Item, dt: number) {
    i.px = i.x;
    i.py = i.y;
    i.prot = i.rot;
    // gravity against air drag: speeds up towards the terminal speed
    i.vy +=
      (i.terminal - i.vy) * DRAG * dt * (i.bumped || i.landed >= 0 ? 3 : 1);
    i.x += i.vx * dt;
    i.y += i.vy * dt;
    i.rot += i.spin * dt;
    const half = ITEM_SIZE / 2;
    if (i.x < half || i.x > WORLD.w - half) {
      i.x = Math.max(half, Math.min(WORLD.w - half, i.x));
      i.vx = -i.vx * 0.6;
    }
    if (i.landed < 0) this.touchBasket(i);
    if (i.landed === Number.POSITIVE_INFINITY) return;

    const floor = GROUND_Y - ITEM_SIZE * 0.4;
    if (i.y >= floor) {
      i.y = floor;
      if (i.landed < 0) {
        i.landed = 0;
        i.vy *= -0.3;
        i.spin *= 2;
        this.emit({ type: "ground", item: i });
      } else {
        i.vy = 0;
        i.vx *= 1 - 6 * dt;
        i.spin *= 1 - 6 * dt;
      }
    }
    if (i.landed >= 0) i.landed += dt;
  }

  private touchBasket(i: Item) {
    const reach = ITEM_SIZE * 0.3;
    const before = i.py + reach;
    const after = i.y + reach;
    if (after < RIM_Y || before > CATCH_FLOOR) return;
    // positions relative to the basket at both ends of the step: a fast item or a
    // fast basket cannot pass through between two steps
    const from = i.px - this.basketPrev;
    const to = i.x - this.basket.x;
    const crossing = before < RIM_Y;
    const at = crossing
      ? from + (to - from) * ((RIM_Y - before) / (after - before || 1))
      : to;
    const swept = from * to < 0;
    const distance = swept && !crossing ? 0 : Math.abs(at);
    if (distance < BASKET_W / 2) {
      i.landed = Number.POSITIVE_INFINITY;
      if (i.bad) {
        this.lives--;
        this.dip.v += 150;
        this.freeze = HIT_STOP;
        this.emit({ type: "boom", item: i });
        return;
      }
      this.score += i.points;
      this.dip.v += 70;
      this.emit({ type: "catch", item: i });
    } else if (
      crossing &&
      !i.bumped &&
      distance < BASKET_W / 2 + RIM_THICKNESS
    ) {
      i.bumped = true;
      i.y = RIM_Y - reach;
      i.vy *= -0.4;
      i.vx = Math.sign(at) * 70 + this.basket.v * 0.1;
      i.spin = Math.sign(at) * 7;
      this.emit({ type: "rim", x: i.x });
    }
  }
}
