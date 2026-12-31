export const rnd = (n: number) => Math.floor(Math.random() * n);
export const sleep = (ms: number) =>
  new Promise<void>((r) => setTimeout(r, ms));
export const fmtDuration = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
