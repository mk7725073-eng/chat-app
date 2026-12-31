import { describe, expect, it } from "vitest";
import { dailyGame, GAMES } from "@/features/games/meta";
import {
  applyResult,
  DEFAULT_PROFILE,
  dailyBonus,
  levelOf,
  unlockAchievements,
} from "./progress";

const fresh = () => structuredClone(DEFAULT_PROFILE);
const now = new Date(2026, 0, 15);
const daily = dailyGame(now).id;
const other = GAMES.find((g) => g.id !== daily)!.id;

describe("applyResult", () => {
  it("rewards stars, coins and xp, doubled on the daily game", () => {
    const p = fresh();
    const a = applyResult(
      p,
      { gameId: other, win: true, score: 1, size: 3 },
      now,
    );
    const b = applyResult(
      p,
      { gameId: daily, win: true, score: 1, size: 3 },
      now,
    );
    expect(a.coins).toBe(30 + a.stars * 20);
    expect(b.coins).toBe((30 + b.stars * 20) * 2);
    expect(p.coins).toBe(a.coins + b.coins);
    expect(p.dailyWin).toBe(1);
  });

  it("gives 5 xp and no coins for a loss", () => {
    const p = fresh();
    applyResult(p, { gameId: "crush", win: false, score: 10, size: 3 }, now);
    expect([p.xp, p.coins, p.played.crush]).toEqual([5, 0, 1]);
  });
});

describe("dailyBonus", () => {
  it("grows with the streak, is capped, and is offered once a day", () => {
    expect(dailyBonus(fresh(), now)).toEqual({ streak: 1, amt: 20 });
    expect(
      dailyBonus({ ...fresh(), lastBonus: "2026-1-14", streak: 9 }, now),
    ).toEqual({ streak: 10, amt: 80 });
    expect(
      dailyBonus({ ...fresh(), lastBonus: "2026-1-12", streak: 9 }, now)
        ?.streak,
    ).toBe(1);
    expect(dailyBonus({ ...fresh(), lastBonus: "2026-1-15" }, now)).toBeNull();
  });
});

describe("achievements", () => {
  it("unlocks each once with 25 coins", () => {
    const p = { ...fresh(), xp: 400 };
    expect(unlockAchievements(p).map((a) => a.id)).toEqual(["lvl5"]);
    expect(unlockAchievements(p)).toEqual([]);
    expect(p.coins).toBe(25);
    expect(levelOf(p.xp)).toBe(5);
  });
});
