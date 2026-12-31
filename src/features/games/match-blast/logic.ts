import { rnd } from "@/lib/random";

export const SIZE = 7;
export const TYPES = 6;
export const TARGET = 1200;
export const MOVES = 20;

export interface Gem {
  id: number;
  t: number;
  r: number;
  c: number;
  /** Row the gem falls from. */
  start: number;
  pop: boolean;
}
export type Grid = (Gem | null)[][];

let nextId = 0;
export const makeGem = (
  t: number,
  r: number,
  c: number,
  start: number,
): Gem => ({
  id: ++nextId,
  t,
  r,
  c,
  start,
  pop: false,
});

/** "row,col" keys of every gem in a line of three or more. */
export function findMatches(g: Grid) {
  const found = new Set<string>();
  for (const horizontal of [true, false]) {
    for (let a = 0; a < SIZE; a++) {
      const at = (b: number) => (horizontal ? g[a][b] : g[b][a]);
      let run = 1;
      for (let b = 1; b <= SIZE; b++) {
        const cur = b < SIZE ? at(b) : null;
        const prev = at(b - 1);
        if (cur && prev && cur.t === prev.t) {
          run++;
          continue;
        }
        if (run >= 3) {
          for (let k = b - run; k < b; k++)
            found.add(horizontal ? `${a},${k}` : `${k},${a}`);
        }
        run = 1;
      }
    }
  }
  return found;
}

export function swapIn(
  g: Grid,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
) {
  const a = g[r1][c1];
  const b = g[r2][c2];
  g[r1][c1] = b;
  g[r2][c2] = a;
  if (b) Object.assign(b, { r: r1, c: c1 });
  if (a) Object.assign(a, { r: r2, c: c2 });
}

export function hasMoves(g: Grid) {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      for (const [dr, dc] of [
        [0, 1],
        [1, 0],
      ]) {
        const r2 = r + dr;
        const c2 = c + dc;
        if (r2 >= SIZE || c2 >= SIZE) continue;
        swapIn(g, r, c, r2, c2);
        const ok = findMatches(g).size > 0;
        swapIn(g, r, c, r2, c2);
        if (ok) return true;
      }
    }
  }
  return false;
}

/** A board with no ready-made matches and at least one legal move. */
export function initialGrid(): Grid {
  const g: Gem[][] = [];
  for (let r = 0; r < SIZE; r++) {
    g[r] = [];
    for (let c = 0; c < SIZE; c++) {
      let t: number;
      do {
        t = rnd(TYPES);
      } while (
        (c > 1 && g[r][c - 1].t === t && g[r][c - 2].t === t) ||
        (r > 1 && g[r - 1][c].t === t && g[r - 2][c].t === t)
      );
      g[r][c] = makeGem(t, r, c, r - SIZE);
    }
  }
  return hasMoves(g) ? g : initialGrid();
}

/** Drops gems into the gaps and fills the top with new ones. */
export function collapse(g: Grid) {
  for (let c = 0; c < SIZE; c++) {
    let write = SIZE - 1;
    for (let r = SIZE - 1; r >= 0; r--) {
      const gem = g[r][c];
      if (!gem) continue;
      if (write !== r) {
        g[write][c] = gem;
        gem.r = write;
        g[r][c] = null;
      }
      write--;
    }
    const missing = write + 1;
    for (let r = 0; r < missing; r++)
      g[r][c] = makeGem(rnd(TYPES), r, c, r - missing);
  }
}
