/* Wrong sign-ins: after 5, locked for 30s, then 60s, 2m ... */
export interface Attempts {
  n: number;
  until?: number;
}

const KEY = "pk_s2";

export const secondsLeft = (a: Attempts, now: number) =>
  a.until ? Math.max(0, Math.ceil((a.until - now) / 1000)) : 0;

export function failed(a: Attempts, now: number): Attempts {
  const n = a.n + 1;
  return n >= 5 ? { n, until: now + 30_000 * 2 ** (n - 5) } : { n };
}

function read(): Attempts {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") ?? { n: 0 };
  } catch {
    return { n: 0 };
  }
}
function write(a: Attempts) {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* storage blocked */
  }
}

export const lockout = {
  left: () => secondsLeft(read(), Date.now()),
  fail: () => write(failed(read(), Date.now())),
  reset: () => write({ n: 0 }),
};
