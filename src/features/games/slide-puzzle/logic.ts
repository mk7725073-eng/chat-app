import { rnd } from "@/lib/random";

/** Cells next to `i` on an N by N board. */
export function neighbors(i: number, N: number) {
  const r = Math.floor(i / N);
  const c = i % N;
  const out: number[] = [];
  if (r > 0) out.push(i - N);
  if (r < N - 1) out.push(i + N);
  if (c > 0) out.push(i - 1);
  if (c < N - 1) out.push(i + 1);
  return out;
}

export const isSolved = (tiles: number[]) => tiles.every((v, i) => v === i + 1);

/** Shuffles by legal moves only, so the board is always solvable. N*N is the gap. */
export function shuffled(N: number): number[] {
  const tiles = Array.from({ length: N * N }, (_, i) => i + 1);
  let gap = N * N - 1;
  let last = -1;
  for (let i = 0; i < 60 * N * N; i++) {
    const options = neighbors(gap, N).filter((x) => x !== last);
    const next = options[rnd(options.length)];
    [tiles[gap], tiles[next]] = [tiles[next], tiles[gap]];
    last = gap;
    gap = next;
  }
  return isSolved(tiles) ? shuffled(N) : tiles;
}

/** The tile an arrow key would slide into the gap, or -1. */
export function tileForKey(tiles: number[], N: number, key: string) {
  const gap = tiles.indexOf(N * N);
  const r = Math.floor(gap / N);
  const c = gap % N;
  const map: Record<string, number> = {
    ArrowUp: r < N - 1 ? gap + N : -1,
    ArrowDown: r > 0 ? gap - N : -1,
    ArrowLeft: c < N - 1 ? gap + 1 : -1,
    ArrowRight: c > 0 ? gap - 1 : -1,
  };
  return map[key] ?? -1;
}
