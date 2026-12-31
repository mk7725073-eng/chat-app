import { useCallback, useEffect, useRef, useState } from "react";

const IDLE_MS = 5 * 60_000;
const WARN_MS = 30_000;
const HIDDEN_MS = 20_000;
const BEAT_MS = 30_000;

/**
 * Locks after 5 idle minutes (warning 30s before) or 20s in the background, and
 * keeps the server session in step: `beat` resolves false once it has ended.
 */
export function useAutoLock(
  active: boolean,
  lock: () => void,
  beat: (used: boolean) => Promise<boolean>,
) {
  const [hidden, setHidden] = useState(false);
  const [warning, setWarning] = useState(false);
  const restart = useRef(() => {});

  useEffect(() => {
    if (!active) return;
    let idle: ReturnType<typeof setTimeout>;
    let warn: ReturnType<typeof setTimeout>;
    let away: ReturnType<typeof setTimeout> | undefined;
    let hiddenAt = 0;
    let idleSince = 0;
    let used = false;
    const onActivity = () => {
      // a sleeping device pauses timers, so check the elapsed time too
      if (idleSince && Date.now() - idleSince >= IDLE_MS) return lock();
      idleSince = Date.now();
      used = true;
      setWarning(false);
      clearTimeout(idle);
      clearTimeout(warn);
      warn = setTimeout(() => setWarning(true), IDLE_MS - WARN_MS);
      idle = setTimeout(lock, IDLE_MS);
    };
    const send = () => {
      const wasUsed = used;
      used = false;
      // offline: try again next time, the server times out on its own
      beat(wasUsed).then(
        (alive) => !alive && lock(),
        () => {},
      );
    };
    restart.current = () => {
      onActivity();
      send();
    };
    onActivity();
    const pulse = setInterval(send, BEAT_MS);
    const onVisibility = () => {
      setHidden(document.hidden);
      clearTimeout(away);
      if (document.hidden) {
        hiddenAt = Date.now();
        away = setTimeout(lock, HIDDEN_MS);
      } else if (hiddenAt && Date.now() - hiddenAt >= HIDDEN_MS) {
        // background tabs throttle timers, so check the elapsed time too
        lock();
      }
    };
    // not "scroll": a new message scrolls the list by itself
    const events = ["pointerdown", "keydown", "touchstart", "wheel"];
    for (const e of events)
      document.addEventListener(e, onActivity, {
        passive: true,
        capture: true,
      });
    document.addEventListener("visibilitychange", onVisibility);
    // already in the background: no change event will come
    if (document.hidden) onVisibility();
    return () => {
      clearTimeout(idle);
      clearTimeout(warn);
      clearTimeout(away);
      clearInterval(pulse);
      for (const e of events)
        document.removeEventListener(e, onActivity, { capture: true });
      document.removeEventListener("visibilitychange", onVisibility);
      setHidden(false);
      setWarning(false);
    };
  }, [active, lock, beat]);

  const stay = useCallback(() => restart.current(), []);
  return { hidden, warning, stay };
}
