import { useCallback, useEffect, useRef, useState } from "react";
import type { Progress } from "../services/backup-service";
import { reason } from "./parts";

/**
 * Runs one long job at a time and shows how far it is. Leaving the screen, which a
 * lock does too, stops it.
 */
export function useRun() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);

  const run = useCallback(
    async <T>(
      label: string,
      job: (signal: AbortSignal, report: (p: Progress) => void) => Promise<T>,
      then: (result: T) => void,
    ) => {
      if (current.current) return;
      const stop = new AbortController();
      current.current = stop;
      setProblem(null);
      setProgress({ label, done: 0, total: 0 });
      try {
        const result = await job(stop.signal, (p) => {
          if (!stop.signal.aborted) setProgress(p);
        });
        if (!stop.signal.aborted) then(result);
      } catch (e) {
        if (!stop.signal.aborted) setProblem(reason(e));
      } finally {
        current.current = null;
        if (!stop.signal.aborted) setProgress(null);
      }
    },
    [],
  );
  return { run, progress, problem };
}
