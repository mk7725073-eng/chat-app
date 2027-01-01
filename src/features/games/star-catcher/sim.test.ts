import { describe, expect, it } from "vitest";
import { STEP } from "../engine/loop";
import {
  CatchSim,
  ITEM_SIZE,
  LIVES,
  RIM_Y,
  type SimEvent,
  TIME,
  WORLD,
} from "./sim";

/** Runs with a scripted random sequence: [bad?, which, x, speed, rot, vx, spin]. */
function world(values: number[]) {
  const events: SimEvent[] = [];
  let i = 0;
  const sim = new CatchSim(
    (e) => events.push(e),
    () => values[i++ % values.length],
  );
  return { sim, events };
}
const GOOD_CENTRE = [0.9, 0, 0.5, 0.5, 0.5, 0.5, 0.5];

describe("star catcher", () => {
  it("turns the basket round at the wall without a delay", () => {
    const { sim } = world([0.9, 0, 0.02, 0.5, 0.5, 0.5, 0.5]);
    sim.keys.left = true;
    for (let i = 0; i < 200; i++) sim.step(STEP);
    const wall = sim.basket.x;
    sim.keys.left = false;
    sim.keys.right = true;
    for (let i = 0; i < 12; i++) sim.step(STEP);
    expect(sim.basket.x).toBeGreaterThan(wall + 2);
  });

  it("catches what falls into the basket, taking as long as the old constant speed", () => {
    const { sim, events } = world(GOOD_CENTRE);
    while (!events.length) sim.step(STEP);
    expect(events[0].type).toBe("catch");
    expect(sim.score).toBe(20);
    const old = (RIM_Y + ITEM_SIZE * 0.7) / (WORLD.h * (0.28 + 0.05));
    expect(sim.elapsed).toBeGreaterThan(old * 0.97);
    expect(sim.elapsed).toBeLessThan(old * 1.03);
  });

  it("does not let a very fast item tunnel through the basket", () => {
    const { sim, events } = world(GOOD_CENTRE);
    sim.step(STEP);
    const [item] = sim.items;
    item.vy = item.terminal = 20_000;
    while (!events.length) sim.step(STEP);
    expect(events[0].type).toBe("catch");
  });

  it("knocks items off the rim and lets near misses hit the ground", () => {
    const { sim, events } = world(GOOD_CENTRE);
    sim.step(STEP);
    sim.items[0].x = sim.items[0].px = sim.basket.x + 39;
    sim.items[0].vx = 0;
    while (!events.some((e) => e.type === "ground")) sim.step(STEP);
    expect(events.map((e) => e.type).slice(0, 2)).toEqual(["rim", "ground"]);
    expect(sim.score).toBe(0);
  });

  it("ends after three bombs", () => {
    const { sim, events } = world([0, 0, 0.5, 0.5, 0.5, 0.5, 0.5]);
    while (!sim.over) sim.step(STEP);
    expect(events.filter((e) => e.type === "boom")).toHaveLength(LIVES);
    expect(sim.lives).toBe(0);
  });

  it("ends when the time is up and keeps the basket inside", () => {
    const { sim } = world([0.9, 0, 0.02, 0.5, 0.5, 0.5, 0.5]);
    sim.keys.right = true;
    let steps = 0;
    while (!sim.over) {
      sim.step(STEP);
      steps++;
      expect(sim.basket.x).toBeLessThanOrEqual(WORLD.w - 35);
    }
    expect(steps * STEP).toBeCloseTo(TIME, 0);
    expect(sim.left).toBe(0);
  });
});
