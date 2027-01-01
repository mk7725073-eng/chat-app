import { useProfile } from "@/features/profile/store";
import { cx } from "@/utils/cx";

export const APP_NAME = "Puzzle Kingdom";

export function AppBar({
  onBrandTap,
  onSound,
  reserveEnd,
}: {
  onBrandTap: () => void;
  onSound: () => void;
  reserveEnd: boolean;
}) {
  const { state: p } = useProfile();
  return (
    <header
      className={cx(
        "sticky top-0 z-20 -mx-1 flex items-center gap-2.5 rounded-b-[18px] bg-gradient-to-b from-[rgba(14,7,44,.92)] to-[rgba(14,7,44,.6)] px-1 py-2.5 max-[370px]:gap-1.5",
        // blurring what scrolls by is hard work for a slow phone
        p.fx === "low" ? "bg-night" : "backdrop-blur-md",
        reserveEnd && "pe-[60px]",
      )}
    >
      <div className="me-auto flex min-w-0 items-center gap-2">
        <div
          aria-hidden
          className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border-2 border-[#f5c842] bg-gradient-to-br from-[#7b46ff] to-[#3a17a0] text-xl shadow-[0_4px_0_#a8700c,0_6px_14px_rgba(0,0,0,.4)] max-[370px]:h-8 max-[370px]:w-8 max-[370px]:text-[17px]"
        >
          🏰
        </div>
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: deliberately not discoverable */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: deliberately not discoverable */}
        <span
          data-brand
          onClick={onBrandTap}
          className="cursor-default select-none truncate font-game text-xl font-bold tracking-[.5px] text-gold max-[420px]:text-[18px] max-[420px]:tracking-normal max-[370px]:text-[15px]"
        >
          {APP_NAME}
        </span>
      </div>
      <div className="flex items-center gap-1.5 rounded-full border-2 border-[#f5c842]/60 bg-gradient-to-b from-black/45 to-black/25 py-[3px] pl-2.5 pr-1 font-game text-[15px] font-semibold text-[#fff3c9] max-[370px]:pr-2.5 max-[370px]:text-[13px]">
        <span aria-hidden>🪙</span>
        <span data-testid="coins">{p.coins}</span>
        <span className="sr-only">coins</span>
        <span
          aria-hidden
          className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-gradient-to-b from-[#9dff8a] to-[#1f9e42] text-[15px] font-bold leading-none text-[#063d16] max-[370px]:hidden"
        >
          +
        </span>
      </div>
      <button
        type="button"
        aria-label={p.snd || p.music ? "Sound on" : "Sound off"}
        onClick={onSound}
        className="h-9 w-9 shrink-0 rounded-full border-2 border-[#f5c842]/60 bg-gradient-to-b from-[#5a2fd0] to-[#2e1585] text-[15px] shadow-[0_3px_0_#1a0b55] max-[370px]:h-8 max-[370px]:w-8"
      >
        {p.snd || p.music ? "🔊" : "🔇"}
      </button>
    </header>
  );
}
