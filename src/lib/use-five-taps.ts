import { useRef } from "react";

/** A click handler for the hidden entries: calls `onFifth` on the fifth quick tap. */
export function useFiveTaps(onFifth: () => void) {
  const taps = useRef({
    n: 0,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  });
  return () => {
    const t = taps.current;
    t.n++;
    clearTimeout(t.timer);
    t.timer = setTimeout(() => {
      t.n = 0;
    }, 1200);
    if (t.n < 5) return;
    t.n = 0;
    onFifth();
  };
}
