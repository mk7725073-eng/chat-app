/* Player progress, saved in localStorage. Client only. */
import { useSyncExternalStore } from "react";
import type { GameId } from "@/features/games/meta";
import { DEFAULT_PROFILE, type Profile, unlockAchievements } from "./progress";

export type Best = Partial<Record<GameId, { score: number; label: string }>>;

const KEY = "pk_p";
const BEST_KEY = "pk_b";

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked */
  }
}

let snapshot: { state: Profile; best: Best } | null = null;
const listeners = new Set<() => void>();

function load() {
  snapshot ??= {
    state: { ...DEFAULT_PROFILE, ...read<Partial<Profile>>(KEY, {}) },
    best: read<Best>(BEST_KEY, {}),
  };
  return snapshot;
}
function commit(state: Profile, best: Best) {
  snapshot = { state, best };
  write(KEY, state);
  write(BEST_KEY, best);
  for (const l of listeners) l();
}

/* another tab played on: take over its progress, or the next save would undo it */
if (typeof window !== "undefined")
  window.addEventListener("storage", (e) => {
    // the key is null when everything was cleared
    if (e.key && e.key !== KEY && e.key !== BEST_KEY) return;
    snapshot = null;
    for (const l of listeners) l();
  });

export const profile = {
  get: () => load().state,
  best: () => load().best,
  update<T>(fn: (p: Profile) => T): T {
    const next = structuredClone(load().state);
    const result = fn(next);
    commit(next, load().best);
    return result;
  },
  setBest(id: GameId, value: { score: number; label: string }) {
    commit(load().state, { ...load().best, [id]: value });
  },
  unlock: () => profile.update(unlockAchievements),
  reset() {
    const { snd, music, vib, fx } = load().state;
    commit({ ...structuredClone(DEFAULT_PROFILE), snd, music, vib, fx }, {});
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export const useProfile = () => useSyncExternalStore(profile.subscribe, load);

export function vibrate(pattern: number | number[]) {
  if (profile.get().vib) navigator.vibrate?.(pattern);
}
