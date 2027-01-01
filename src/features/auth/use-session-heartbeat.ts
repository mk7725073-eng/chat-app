import { useEffect, useState } from "react";

const BEAT_MS = 30_000;

/**
 * Keeps the server session in step while `active`: `beat` resolves false once
 * the session has ended. Nothing here signs out for being idle or in the
 * background; `hidden` only says the page is out of sight.
 */
export function useSessionHeartbeat(
  active: boolean,
  lock: () => void,
  beat: (cameBack: boolean) => Promise<boolean>,
) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!active) return;
    const send = (cameBack: boolean) => {
      // offline: try again next time
      beat(cameBack).then(
        (alive) => !alive && lock(),
        () => {},
      );
    };
    const pulse = setInterval(send, BEAT_MS, false);
    const onVisibility = () => {
      setHidden(document.hidden);
      // a sleeping device pauses timers, so the token may have run out
      if (!document.hidden) send(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    // already in the background: no change event will come
    if (document.hidden) setHidden(true);
    return () => {
      clearInterval(pulse);
      document.removeEventListener("visibilitychange", onVisibility);
      setHidden(false);
    };
  }, [active, lock, beat]);

  return hidden;
}
