import { type GameId, gameById } from "@/features/games/meta";
import { GAME_COMPONENTS } from "@/features/games/registry";
import type { GameProps } from "@/features/games/shared";

export function PlayScreen({
  gameId,
  runKey,
  onBack,
  ...props
}: GameProps & { gameId: GameId; runKey: number; onBack: () => void }) {
  const Game = GAME_COMPONENTS[gameId];
  return (
    <section className="mx-auto max-w-[460px] animate-fade-up">
      <div className="mt-2.5 mb-3.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <button
          type="button"
          data-back
          onClick={onBack}
          className="justify-self-start whitespace-nowrap rounded-full border border-gold/45 bg-black/25 px-3 py-[7px] text-[13px] font-medium text-gold outline-none focus-visible:ring-2 focus-visible:ring-gold"
        >
          ← Games
        </button>
        <h1 className="gold-text title-shadow text-center text-[clamp(26px,7vw,34px)] leading-tight">
          {gameById(gameId).name}
        </h1>
        <span />
      </div>
      <Game key={runKey} {...props} />
    </section>
  );
}
