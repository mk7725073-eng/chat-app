import { dailyGame, GAMES, type GameId } from "@/features/games/meta";
import { levelOf } from "@/features/profile/progress";
import { useProfile } from "@/features/profile/store";
import { cx } from "@/utils/cx";

function greeting() {
  const h = new Date().getHours();
  return `${h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"} ✨`;
}

export function HomeScreen({ onPlay }: { onPlay: (id: GameId) => void }) {
  const { state: p, best } = useProfile();
  const level = levelOf(p.xp);
  const daily = dailyGame();
  return (
    <section className="animate-fade-up">
      <div className="mt-[18px] flex items-center gap-3.5 rounded-[20px] border-2 border-gold/35 bg-gradient-to-br from-[rgba(123,70,255,.35)] to-white/5 px-4 py-3.5">
        <div className="relative flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full border-[3px] border-white bg-gradient-to-br from-[#ffe27a] to-[#f5a623] text-[26px] shadow-[0_0_0_3px_#f5c842,0_6px_14px_rgba(0,0,0,.4)]">
          <span aria-hidden>😎</span>
          <b className="absolute -bottom-1.5 -right-1.5 rounded-[10px] border-2 border-white bg-gradient-to-b from-[#ff5a8a] to-[#d61f5a] px-1.5 font-game text-[11px] text-white">
            {level}
          </b>
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-[15px] font-semibold">{greeting()}</h1>
          <div className="mb-1.5 mt-0.5 text-xs opacity-75">
            Level {level} • {p.xp % 100}/100 XP
          </div>
          <div className="h-2.5 overflow-hidden rounded-md border border-white/15 bg-black/35">
            <i
              className="block h-full rounded-md bg-gradient-to-r from-[#38d9f5] via-[#7b46ff] to-[#ff5a8a] shadow-[0_0_10px_rgba(123,70,255,.8)] transition-[width] duration-700"
              style={{ width: `${p.xp % 100}%` }}
            />
          </div>
        </div>
      </div>

      <button
        type="button"
        data-game={daily.id}
        onClick={() => onPlay(daily.id)}
        className="shine-overlay relative mt-3.5 flex w-full items-center gap-3.5 overflow-hidden rounded-[20px] border-2 border-white/35 bg-gradient-to-r from-[#ff8a3d] via-[#ff3d6e] to-[#7b46ff] px-4 py-3.5 text-left text-cream shadow-[0_12px_30px_rgba(0,0,0,.35)]"
      >
        <span
          aria-hidden
          className="animate-[bob_2.2s_ease-in-out_infinite] text-[34px]"
        >
          {daily.icon}
        </span>
        <span>
          <b className="block text-[15px]">Daily Challenge</b>
          <small className="text-xs opacity-85">
            {daily.name} jeeto, 2x coins pao
          </small>
        </span>
        <span className="ml-auto whitespace-nowrap rounded-full bg-gradient-to-b from-[#fff0b0] via-[#f5c842] to-[#e0a21a] px-3.5 py-1.5 font-game text-xs font-semibold text-[#4a2a00] shadow-[0_3px_0_#a8700c]">
          Play ▸
        </span>
      </button>

      <h2 className="mx-0.5 mt-6 mb-[-12px] font-game text-2xl font-semibold text-gold">
        All Games
      </h2>
      <div className="mt-7 grid grid-cols-4 gap-[18px] max-[900px]:grid-cols-2 max-[520px]:mt-5 max-[520px]:gap-3">
        {GAMES.map((g, i) => {
          const b = best[g.id];
          const stars = p.bestStars[g.id] ?? 0;
          const ribbon =
            daily.id === g.id
              ? ["DAILY", "from-[#f5c842] to-[#ff9f1a] text-[#4a2a00]"]
              : g.ribbon;
          return (
            <button
              type="button"
              key={g.id}
              data-game={g.id}
              onClick={() => onPlay(g.id)}
              style={{ animationDelay: `${i * 0.08}s` }}
              className="glass relative flex animate-card-in flex-col overflow-hidden rounded-[22px] p-3.5 text-left text-cream shadow-[0_18px_40px_rgba(0,0,0,.35)] transition-transform hover:-translate-y-1 hover:border-gold active:scale-[.98] max-[520px]:rounded-[18px] max-[520px]:p-2.5"
            >
              {ribbon && (
                <span className={`ribbon bg-gradient-to-r ${ribbon[1]}`}>
                  {ribbon[0]}
                </span>
              )}
              <span
                aria-hidden
                className="shine-overlay relative mb-3 flex h-[120px] w-full items-center justify-center overflow-hidden rounded-2xl text-[56px] shadow-[inset_0_0_0_1px_rgba(255,255,255,.15),inset_0_-20px_40px_rgba(0,0,0,.25)] max-[520px]:mb-2.5 max-[520px]:h-[86px] max-[520px]:text-[42px]"
                style={{ background: g.bg }}
              >
                <span className="inline-block animate-bob drop-shadow-[0_8px_10px_rgba(0,0,0,.4)]">
                  {g.icon}
                </span>
              </span>
              <span className="font-game text-[21px] font-semibold leading-tight text-gold max-[520px]:text-[19px]">
                {g.name}
              </span>
              <span
                role="img"
                aria-label={`${stars} of 3 stars`}
                className="mb-1.5 text-xs tracking-wide"
              >
                {[0, 1, 2].map((k) => (
                  <i
                    key={k}
                    className={cx(
                      "not-italic",
                      k >= stars && "opacity-25 grayscale",
                    )}
                  >
                    ⭐
                  </i>
                ))}
              </span>
              <span className="mt-1 mb-2 min-h-9 text-[12.5px] opacity-75 max-[520px]:min-h-[30px] max-[520px]:text-[11px]">
                {g.desc}
              </span>
              <span className="mt-auto flex w-full items-center justify-between gap-1.5 text-[11px]">
                <span className="opacity-80 max-[520px]:hidden">
                  {b ? `🏅 ${b.label}` : "New"}
                </span>
                <span className="pill-green whitespace-nowrap rounded-full px-3.5 py-[5px] text-[13px] font-semibold max-[520px]:w-full max-[520px]:text-center">
                  Play ▸
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
