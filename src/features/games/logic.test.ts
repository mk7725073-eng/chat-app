import { describe, expect, it } from "vitest";
import {
  collapse,
  findMatches,
  type Grid,
  hasMoves,
  initialGrid,
  makeGem,
  SIZE,
} from "./match-blast/logic";
import { newDeck } from "./memory-flip/logic";
import { gameById } from "./meta";
import { neighbors, shuffled, tileForKey } from "./slide-puzzle/logic";

/** Parity test for a sliding puzzle with the gap as tile N*N. */
function solvable(tiles: number[], N: number) {
  const list = tiles.filter((v) => v !== N * N);
  let inversions = 0;
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++)
      if (list[i] > list[j]) inversions++;
  if (N % 2) return inversions % 2 === 0;
  const rowFromBottom = N - Math.floor(tiles.indexOf(N * N) / N);
  return (inversions + rowFromBottom) % 2 === 1;
}

describe("slide puzzle", () => {
  it.each([3, 4])("shuffles a %i board into a solvable state", (N) => {
    for (let i = 0; i < 25; i++) expect(solvable(shuffled(N), N)).toBe(true);
  });

  it("finds neighbours and arrow-key targets", () => {
    expect(neighbors(0, 3)).toEqual([3, 1]);
    const solved = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(tileForKey(solved, 3, "ArrowRight")).toBe(7);
    expect(tileForKey(solved, 3, "ArrowUp")).toBe(-1);
  });
});

describe("match blast", () => {
  /** A board with no lines of three. */
  const plain = (): Grid =>
    Array.from({ length: SIZE }, (_, r) =>
      Array.from({ length: SIZE }, (_, c) => makeGem((c + 2 * r) % 6, r, c, r)),
    );

  it("detects lines of three in both directions", () => {
    const g = plain();
    expect(findMatches(g).size).toBe(0);
    for (const c of [0, 1, 2]) g[0][c]!.t = 5;
    for (const r of [3, 4, 5]) g[r][5]!.t = 4;
    expect([...findMatches(g)].sort()).toEqual([
      "0,0",
      "0,1",
      "0,2",
      "3,5",
      "4,5",
      "5,5",
    ]);
  });

  it("starts with no matches and a legal move", () => {
    const g = initialGrid();
    expect(findMatches(g).size).toBe(0);
    expect(hasMoves(g)).toBe(true);
  });

  it("fills every gap after a clear", () => {
    const g = plain();
    g[6][0] = null;
    g[5][0] = null;
    collapse(g);
    expect(g.flat().every(Boolean)).toBe(true);
    expect(g.flat().every((gem, i) => gem?.r === Math.floor(i / SIZE))).toBe(
      true,
    );
  });
});

describe("memory and stars", () => {
  it("deals 8 pairs", () => {
    const deck = newDeck();
    expect(deck).toHaveLength(16);
    expect(new Set(deck).size).toBe(8);
  });

  it("scores stars by the original thresholds", () => {
    expect(gameById("puzzle").stars(40, { size: 3 })).toBe(3);
    expect(gameById("puzzle").stars(301, { size: 4 })).toBe(1);
    expect(gameById("memory").stars(18, { size: 3 })).toBe(2);
    expect(gameById("crush").stars(2200, { size: 3 })).toBe(3);
    expect(gameById("catch").stars(419, { size: 3 })).toBe(1);
  });
});
