/* Pure reward rules: no storage, no sound. */
import { dailyGame, GAMES, type GameId } from "@/features/games/meta";

export interface Profile {
  coins: number;
  xp: number;
  wins: Partial<Record<GameId, number>>;
  played: Partial<Record<GameId, number>>;
  bestStars: Partial<Record<GameId, number>>;
  snd: boolean;
  music: boolean;
  /** What the sound button switched off, to switch on again. */
  muted?: { snd: boolean; music: boolean };
  vib: boolean;
  /** Game effects; auto adapts to the device. */
  fx: "auto" | "high" | "low";
  ach: Record<string, 1>;
  redeemed: Record<string, 1>;
  stars3: number;
  lastBonus?: string;
  streak?: number;
  dailyWin?: 1;
  hardPuzzle?: 1;
}

export const DEFAULT_PROFILE: Profile = {
  coins: 0,
  xp: 0,
  wins: {},
  played: {},
  bestStars: {},
  snd: true,
  music: true,
  vib: true,
  fx: "auto",
  ach: {},
  redeemed: {},
  stars3: 0,
};

export const GIFT_CODES: Record<string, number> = { KING100: 100, BONUS50: 50 };

export const levelOf = (xp: number) => Math.floor(xp / 100) + 1;

export const todayStr = (d = new Date()) =>
  `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export interface Bonus {
  /** The day it is for, even when claimed after midnight. */
  day: string;
  streak: number;
  amt: number;
}

/** The daily bonus still to be claimed today, or null. */
export function dailyBonus(p: Profile, now = new Date()): Bonus | null {
  if (p.lastBonus === todayStr(now)) return null;
  const yesterday = todayStr(new Date(now.getTime() - 864e5));
  const streak = p.lastBonus === yesterday ? (p.streak ?? 0) + 1 : 1;
  return {
    day: todayStr(now),
    streak,
    amt: Math.min(20 + (streak - 1) * 10, 80),
  };
}

/** The sound button: everything off, or back to what was on before (mutates `p`). */
export function toggleMute(p: Profile) {
  const { snd, music } = p;
  const on = snd || music;
  const before = p.muted ?? { snd: true, music: true };
  p.snd = !on && before.snd;
  p.music = !on && before.music;
  p.muted = on ? { snd, music } : undefined;
}

const winCoins = (stars: number, daily: boolean) =>
  (30 + stars * 20) * (daily ? 2 : 1);

/** Applies one finished round to the profile (mutates `p`). */
export function applyResult(
  p: Profile,
  r: { gameId: GameId; win: boolean; score?: number; size: number },
  now = new Date(),
) {
  const game = GAMES.find((g) => g.id === r.gameId) ?? GAMES[0];
  p.played[r.gameId] = (p.played[r.gameId] ?? 0) + 1;
  if (!r.win) {
    p.xp += 5;
    return { stars: 0, coins: 0, daily: false };
  }
  const stars = game.stars(r.score ?? 0, { size: r.size });
  const daily = dailyGame(now).id === r.gameId;
  const coins = winCoins(stars, daily);
  p.coins += coins;
  p.xp += 15 + stars * 10;
  p.wins[r.gameId] = (p.wins[r.gameId] ?? 0) + 1;
  p.bestStars[r.gameId] = Math.max(p.bestStars[r.gameId] ?? 0, stars);
  if (stars === 3) p.stars3++;
  if (daily) p.dailyWin = 1;
  if (r.gameId === "puzzle" && r.size === 4) p.hardPuzzle = 1;
  return { stars, coins, daily };
}

export interface Achievement {
  id: string;
  /** Icon (emoji). */
  i: string;
  n: string;
  d: string;
  ok: (p: Profile) => unknown;
}

const totalWins = (p: Profile) =>
  Object.values(p.wins).reduce((a, b) => a + b, 0);

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: "first",
    i: "🥇",
    n: "Pehli Jeet",
    d: "Koi bhi game jeeto",
    ok: (p) => totalWins(p) > 0,
  },
  {
    id: "all4",
    i: "🎯",
    n: "All Rounder",
    d: "Charon games jeeto",
    ok: (p) => GAMES.every((g) => p.wins[g.id]),
  },
  {
    id: "stars",
    i: "⭐",
    n: "Perfect",
    d: "3 stars pao",
    ok: (p) => p.stars3 > 0,
  },
  {
    id: "rich",
    i: "🪙",
    n: "Rich Collector",
    d: "500 coins jama karo",
    ok: (p) => p.coins >= 500,
  },
  {
    id: "lvl5",
    i: "🚀",
    n: "Level 5 Hero",
    d: "Level 5 tak pahuncho",
    ok: (p) => levelOf(p.xp) >= 5,
  },
  {
    id: "daily",
    i: "📅",
    n: "Daily Player",
    d: "Daily challenge jeeto",
    ok: (p) => p.dailyWin,
  },
  {
    id: "hard",
    i: "🧩",
    n: "Puzzle Pro",
    d: "4×4 puzzle solve karo",
    ok: (p) => p.hardPuzzle,
  },
  {
    id: "crown",
    i: "🏆",
    n: "Champion",
    d: "Total 10 games jeeto",
    ok: (p) => totalWins(p) >= 10,
  },
];

/** Unlocks what is newly earned (+25 coins each) and returns it (mutates `p`). */
export function unlockAchievements(p: Profile) {
  const fresh = ACHIEVEMENTS.filter((a) => !p.ach[a.id] && a.ok(p));
  for (const a of fresh) {
    p.ach[a.id] = 1;
    p.coins += 25;
  }
  return fresh;
}
