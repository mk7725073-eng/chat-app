import { useCallback, useEffect, useState } from "react";
import { usePrivateArea } from "@/features/auth/use-private-area";
import { type GameId, gameById } from "@/features/games/meta";
import {
  type Achievement,
  applyResult,
  dailyBonus,
  GIFT_CODES,
  levelOf,
  todayStr,
} from "@/features/profile/progress";
import { music, sfx } from "@/features/profile/sound";
import { profile, vibrate } from "@/features/profile/store";
import { sleep } from "@/lib/random";
import { AppBar } from "./app-bar";
import { Background, Rain, Splash } from "./effects";
import { BonusModal, RedeemModal, type Result, ResultModal } from "./modals";
import { HomeScreen } from "./screens/home";
import { PlayScreen } from "./screens/play";
import { SettingsScreen } from "./screens/settings";
import { TrophiesScreen } from "./screens/trophies";
import { type Tab, TabBar } from "./tab-bar";
import { say, Toast } from "./toast";

function announce(fresh: Achievement[]) {
  for (const [i, a] of fresh.entries()) {
    setTimeout(
      () => {
        sfx("level");
        say(`Achievement: ${a.n} (+25 coins)`);
      },
      1800 + i * 2600,
    );
  }
}

export function App() {
  const [splash, setSplash] = useState(true);
  const [screen, setScreen] = useState<Tab | "play">("home");
  const [gameId, setGameId] = useState<GameId>("puzzle");
  const [runKey, setRunKey] = useState(0);
  const [puzzleSize, setPuzzleSize] = useState(3);
  const [result, setResult] = useState<Result | null>(null);
  const [rain, setRain] = useState(0);
  const [bonus, setBonus] = useState<{ streak: number; amt: number } | null>(
    null,
  );
  const [redeem, setRedeem] = useState(false);

  const openGame = useCallback((id: GameId) => {
    setGameId(id);
    setRunKey((k) => k + 1);
    setResult(null);
    setScreen("play");
    window.scrollTo(0, 0);
  }, []);
  const goTab = (tab: Tab) => {
    setScreen(tab);
    setResult(null);
    window.scrollTo(0, 0);
  };

  const privateArea = usePrivateArea({
    say,
    onPanic: useCallback(() => {
      setRedeem(false);
      openGame("crush");
    }, [openGame]),
  });

  /* splash, then the daily bonus */
  useEffect(() => {
    let later: ReturnType<typeof setTimeout>;
    const timer = setTimeout(() => {
      setSplash(false);
      later = setTimeout(() => setBonus(dailyBonus(profile.get())), 500);
    }, 1400);
    return () => {
      clearTimeout(timer);
      clearTimeout(later);
    };
  }, []);
  const claimBonus = () => {
    if (!bonus) return;
    profile.update((p) => {
      p.lastBonus = todayStr();
      p.streak = bonus.streak;
      p.coins += bonus.amt;
    });
    sfx("coin");
    setBonus(null);
    say(`+${bonus.amt} coins`);
    announce(profile.unlock());
  };

  /* music starts on the first touch; UI click sound */
  useEffect(() => {
    const onDown = () => {
      if (profile.get().music && !music.timer && !document.hidden)
        music.start();
    };
    const onClick = (e: MouseEvent) => {
      if (
        (e.target as Element).closest?.(
          ".btn,[data-tab],[data-game],[aria-pressed]",
        )
      )
        sfx("tap");
    };
    const onVisibility = () =>
      document.hidden ? music.pause() : music.resume();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("click", onClick, true);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("visibilitychange", onVisibility);
      music.stop();
    };
  }, []);

  const finish = useCallback(
    (win: boolean, title: string, text: string, score: number) => {
      const game = gameById(gameId);
      const levelBefore = levelOf(profile.get().xp);
      const outcome = profile.update((p) =>
        applyResult(p, { gameId, win, score, size: puzzleSize }),
      );
      let newBest = false;
      const prev = profile.best()[gameId];
      if (
        !prev ||
        (game.lowerBetter ? score < prev.score : score > prev.score)
      ) {
        profile.setBest(gameId, { score, label: game.fmtBest(score) });
        newBest = !!prev || win;
      }
      announce(profile.unlock());
      const level = levelOf(profile.get().xp);
      if (level > levelBefore) {
        setTimeout(() => {
          sfx("level");
          say(`You reached level ${level}`);
        }, 1500);
      }
      sfx(win ? "win" : "lose");
      vibrate(win ? [30, 40, 30] : 80);
      if (win) setRain((r) => r + 1);
      setTimeout(
        () =>
          setResult({
            win,
            stars: outcome.stars,
            title,
            text,
            coins: outcome.coins,
            daily: outcome.daily,
            newBest,
          }),
        win ? 900 : 400,
      );
    },
    [gameId, puzzleSize],
  );

  const doRedeem = async (code: string) => {
    await sleep(600);
    const gift = GIFT_CODES[code];
    if (!gift) return "Invalid code";
    if (profile.get().redeemed[code]) return "Code already used";
    profile.update((p) => {
      p.redeemed[code] = 1;
      p.coins += gift;
    });
    setRedeem(false);
    sfx("coin");
    say(`+${gift} coins added`);
    announce(profile.unlock());
    return null;
  };

  const toggleSound = () => {
    const on = !(profile.get().snd || profile.get().music);
    profile.update((p) => {
      p.snd = on;
      p.music = on;
    });
    on ? music.start() : music.stop();
  };

  return (
    <>
      <Background />
      <Splash gone={!splash} />
      <div className="relative z-[1] mx-auto w-full max-w-[1000px] px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-[max(6px,env(safe-area-inset-top))] landscape-short:pb-[70px]">
        <AppBar
          onBrandTap={privateArea.brandTap}
          onSound={toggleSound}
          reserveEnd={privateArea.active}
        />
        {screen === "home" && <HomeScreen onPlay={openGame} />}
        {screen === "trophies" && <TrophiesScreen />}
        {screen === "settings" && (
          <SettingsScreen onRedeem={() => setRedeem(true)} />
        )}
        {screen === "play" && (
          <PlayScreen
            gameId={gameId}
            runKey={runKey}
            onBack={() => goTab("home")}
            onFinish={finish}
            restart={() => setRunKey((k) => k + 1)}
            toast={say}
            size={puzzleSize}
            setSize={(n) => {
              setPuzzleSize(n);
              setRunKey((k) => k + 1);
            }}
          />
        )}
      </div>
      <TabBar screen={screen} hidden={screen === "play"} onTab={goTab} />
      {rain > 0 && <Rain key={rain} />}
      <Toast bottom={!!result} />
      <ResultModal
        result={result}
        onHome={() => goTab("home")}
        onAgain={() => openGame(gameId)}
      />
      <BonusModal bonus={bonus} onClaim={claimBonus} />
      <RedeemModal
        open={redeem}
        onClose={() => setRedeem(false)}
        onRedeem={doRedeem}
      />
      {privateArea.element}
    </>
  );
}
