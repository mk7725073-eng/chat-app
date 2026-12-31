import { describe, expect, it } from "vitest";
import { advance, STEP } from "./loop";
import { Particles, POOL_SIZE } from "./particles";
import { atRest, stepSpring } from "./spring";

describe("fixed step", () => {
  it.each([30, 60, 144])("runs the same simulation at %i fps", (fps) => {
    const s = { x: 0, v: 0 };
    let acc = 0;
    let steps = 0;
    for (let i = 0; i < fps; i++) {
      acc = advance(acc, 1 / fps, (dt) => {
        if (steps++ < 119) stepSpring(s, 1, 400, 20, dt);
      });
    }
    expect(steps).toBeGreaterThanOrEqual(119);
    expect(steps).toBeLessThanOrEqual(120);
    const ref = { x: 0, v: 0 };
    for (let i = 0; i < 119; i++) stepSpring(ref, 1, 400, 20, STEP);
    expect(s.x).toBe(ref.x);
  });

  it("does not try to catch up after a long pause", () => {
    let steps = 0;
    advance(0, 30, () => steps++);
    expect(steps).toBe(12);
  });
});

describe("spring", () => {
  it("settles on its target", () => {
    const s = { x: 0, v: 0 };
    for (let i = 0; i < 120; i++) stepSpring(s, 1, 1100, 58, STEP);
    expect(atRest(s, 1)).toBe(true);
  });
});

describe("particles", () => {
  it("never grows past the pool and empties itself", () => {
    const p = new Particles();
    const burst = {
      x: 0,
      y: 0,
      count: 200,
      colors: ["#fff"],
      shape: "dot" as const,
      speed: 10,
      size: 2,
      life: 0.5,
    };
    p.burst(burst);
    p.burst(burst);
    expect(p.count).toBe(POOL_SIZE);
    for (let i = 0; i < 120; i++) p.step(STEP);
    expect(p.count).toBe(0);
  });
});
