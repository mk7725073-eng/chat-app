import { describe, expect, it } from "vitest";
import { STEP } from "../engine/loop";
import { bodyAtRest, makeBody, stepBodies } from "./board-physics";
import { SIZE } from "./logic";

describe("falling gems", () => {
  it("land in their rows without passing through each other", () => {
    // a full column dropping from above, plus one that only falls two cells
    const column = Array.from({ length: SIZE }, (_, r) =>
      makeBody(r, 0, r, 0, r - SIZE),
    );
    const single = makeBody(99, 0, 4, 3, 2);
    const bodies = [...column, single];
    let landings = 0;
    let steps = 0;
    while (!bodies.every(bodyAtRest) && steps < 600) {
      stepBodies(bodies, STEP, () => landings++);
      steps++;
      const sorted = [...column].sort((a, b) => a.row - b.row);
      for (let i = 1; i < sorted.length; i++) {
        expect(sorted[i].y.x - sorted[i - 1].y.x).toBeGreaterThan(1 - 1e-6);
      }
      for (const b of bodies) expect(b.y.x).toBeLessThanOrEqual(b.row + 1e-9);
    }
    expect(steps * STEP).toBeLessThan(1.5);
    expect(landings).toBeGreaterThan(0);
    for (const b of bodies) expect(b.y.x).toBeCloseTo(b.row, 1);
  });
});
