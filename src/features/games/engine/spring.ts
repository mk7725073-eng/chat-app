export interface Spring {
  x: number;
  v: number;
}

/** One semi-implicit Euler step of a damped spring pulling `s` to `target`. */
export function stepSpring(
  s: Spring,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
) {
  s.v += ((target - s.x) * stiffness - s.v * damping) * dt;
  s.x += s.v * dt;
}

export const atRest = (s: Spring, target: number, eps = 0.002) =>
  Math.abs(s.x - target) < eps && Math.abs(s.v) < eps * 20;
