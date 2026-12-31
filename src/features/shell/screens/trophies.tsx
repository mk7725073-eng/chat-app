import { GAMES } from "@/features/games/meta";
import { ACHIEVEMENTS } from "@/features/profile/progress";
import { useProfile } from "@/features/profile/store";
import { cx } from "@/utils/cx";

const tile =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[22px]";

export function TrophiesScreen() {
  const { state: p, best } = useProfile();
  return (
    <section className="animate-fade-up">
      <h1 className="gold-text title-shadow mt-4 text-[clamp(28px,7.5vw,42px)]">
        Trophies
      </h1>
      <p className="text-sm opacity-75">Aapke best scores aur jeet</p>
      <ul className="mt-[18px] overflow-hidden rounded-[20px] border border-gold/30 bg-white/5">
        {GAMES.map((g) => (
          <li
            key={g.id}
            className="flex items-center gap-3 border-b border-gold/15 px-4 py-3.5"
          >
            <span aria-hidden className={tile} style={{ background: g.bg }}>
              {g.icon}
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-sm">{g.name}</b>
              <small className="text-xs opacity-70">
                {p.wins[g.id] ?? 0} wins • {p.played[g.id] ?? 0} played
              </small>
            </span>
            <span className="text-right text-sm font-semibold text-gold">
              {best[g.id] ? `🏅 ${best[g.id]?.label}` : "—"}
            </span>
          </li>
        ))}
        <li className="flex items-center gap-3 px-4 py-3.5">
          <span aria-hidden className={cx(tile, "bg-gold-2")}>
            🪙
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-sm">Total coins</b>
            <small className="text-xs opacity-70">
              Har jeet par coins milte hain
            </small>
          </span>
          <span className="text-sm font-semibold text-gold">{p.coins}</span>
        </li>
      </ul>
      <h2 className="mx-0.5 mt-6 font-game text-2xl font-semibold text-gold">
        Achievements
      </h2>
      <ul className="mt-3.5 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
        {ACHIEVEMENTS.map((a) => {
          const got = !!p.ach[a.id];
          return (
            <li
              key={a.id}
              data-got={got}
              className={cx(
                "rounded-2xl border p-3 text-center",
                got
                  ? "border-gold bg-gradient-to-br from-gold/20 to-white/5"
                  : "border-gold/25 bg-white/5",
              )}
            >
              <div
                aria-hidden
                className={cx("text-3xl", !got && "opacity-35 grayscale")}
              >
                {a.i}
              </div>
              <b className="mt-1 block text-[13px]">{a.n}</b>
              <small className="text-[11px] opacity-65">{a.d}</small>
              {got && <span className="sr-only">Earned</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
