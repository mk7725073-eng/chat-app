import { useCallback, useEffect, useRef, useState } from "react";
import { usePrivateArea } from "@/features/auth/use-private-area";
import { type GameId, gameById } from "@/features/games/meta";
import {
  type Achievement,
  applyResult,
  type Bonus,
  dailyBonus,
  GIFT_CODES,
  levelOf,
  todayStr,
  toggleMute,
} from "@/features/profile/progress";
import { music, sfx, wakeAudio } from "@/features/profile/sound";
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

/** One after another, so each can be read before the next takes its place. */
function announce(messages: string[]) {
  for (const [i, message] of messages.entries()) {
    setTimeout(
      () => {
        sfx("level");
        say(message);
      },
      1500 + i * 2600,
    );
  }
}
const unlocked = (fresh: Achievement[]) =>
  fresh.map((a) => `Achievement: ${a.n} (+25 coins)`);

export function App() {
  const [splash, setSplash] = useState(true);
  const [screen, setScreen] = useState<Tab | "play">("home");
  const [gameId, setGameId] = useState<GameId>("puzzle");
  const [runKey, setRunKey] = useState(0);
  const [puzzleSize, setPuzzleSize] = useState(3);
  const [result, setResult] = useState<Result | null>(null);
  const [rain, setRain] = useState(0);
  const [bonus, setBonus] = useState<Bonus | null>(null);
  const [redeem, setRedeem] = useState(false);
  const [today, setToday] = useState(() => todayStr());
  const pendingResult = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Every change of screen or round drops the last round's result, shown or not. */
  const clearResult = useCallback(() => {
    clearTimeout(pendingResult.current);
    setResult(null);
  }, []);
  const openGame = useCallback(
    (id: GameId) => {
      setGameId(id);
      setRunKey((k) => k + 1);
      clearResult();
      setScreen("play");
      window.scrollTo(0, 0);
    },
    [clearResult],
  );
  const goTab = useCallback(
    (tab: Tab) => {
      setScreen(tab);
      clearResult();
      window.scrollTo(0, 0);
    },
    [clearResult],
  );
  const restart = () => {
    clearResult();
    setRunKey((k) => k + 1);
  };

  const privateArea = usePrivateArea({
    say,
    onPanic: useCallback(() => {
      setRedeem(false);
      openGame("crush");
    }, [openGame]),
  });

  // a round must not go on behind the panel, or its result would cover it
  const inPrivate = privateArea.active;
  useEffect(() => {
    if (!inPrivate) return;
    goTab("home");
    setRain(0);
  }, [inPrivate, goTab]);

  useEffect(() => {
    const timer = setTimeout(() => setSplash(false), 1400);
    return () => clearTimeout(timer);
  }, []);
  /* the app may stay open over midnight */
  useEffect(() => {
    const check = () => {
      if (!document.hidden) setToday(todayStr());
    };
    const timer = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  /* the daily bonus, as soon as nothing else is going on */
  const { signingIn } = privateArea;
  const free =
    !splash && screen !== "play" && !inPrivate && !signingIn && !bonus;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new day brings a new one
  useEffect(() => {
    if (!free) return;
    const timer = setTimeout(() => setBonus(dailyBonus(profile.get())), 500);
    return () => clearTimeout(timer);
  }, [free, today]);
  const claimBonus = () => {
    if (!bonus) return;
    setBonus(null);
    // already claimed in another tab
    if (profile.get().lastBonus === bonus.day) return;
    profile.update((p) => {
      p.lastBonus = bonus.day;
      p.streak = bonus.streak;
      p.coins += bonus.amt;
    });
    sfx("coin");
    say(`+${bonus.amt} coins`);
    announce(unlocked(profile.unlock()));
  };

  /* music starts on the first touch; UI click sound */
  useEffect(() => {
    const onDown = () => {
      if (profile.get().music && !music.timer && !document.hidden)
        music.start();
    };
    const onClick = (e: MouseEvent) => {
      // on iPhones only a finished tap may switch the sound on
      wakeAudio();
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
      const fresh = unlocked(profile.unlock());
      const level = levelOf(profile.get().xp);
      announce(
        level > levelBefore ? [`You reached level ${level}`, ...fresh] : fresh,
      );
      sfx(win ? "win" : "lose");
      vibrate(win ? [30, 40, 30] : 80);
      if (win) setRain((r) => r + 1);
      pendingResult.current = setTimeout(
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
    announce(unlocked(profile.unlock()));
    return null;
  };

  const toggleSound = () => {
    profile.update(toggleMute);
    profile.get().music ? music.start() : music.stop();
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
            restart={restart}
            toast={say}
            size={puzzleSize}
            setSize={(n) => {
              setPuzzleSize(n);
              restart();
            }}
          />
        )}
      </div>
      <TabBar screen={screen} hidden={screen === "play"} onTab={goTab} />
      {rain > 0 && <Rain key={rain} />}
      <Toast bottom={!!result} />
      <ResultModal
        // it would take the keyboard from a sign-in box on top of it
        result={signingIn ? null : result}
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
