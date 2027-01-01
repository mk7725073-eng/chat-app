import { useProfile } from "@/features/profile/store";
import { cx } from "@/utils/cx";

export type Tab = "home" | "trophies" | "settings";

const TABS: [Tab, string, string][] = [
  ["home", "🎮", "Games"],
  ["trophies", "🏆", "Trophies"],
  ["settings", "⚙️", "Settings"],
];

/** The floating bottom bar, at every screen width; slides away during a game. */
export function TabBar({
  screen,
  onTab,
  hidden,
}: {
  screen: string;
  onTab: (tab: Tab) => void;
  hidden: boolean;
}) {
  const low = useProfile().state.fx === "low";
  return (
    <nav
      aria-label="Main"
      inert={hidden}
      className={cx(
        "fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 z-30 flex w-[min(420px,calc(100vw-24px))] -translate-x-1/2 gap-1 rounded-[26px] border-2 border-gold/45 bg-[rgba(20,10,60,.88)] p-1.5 shadow-[0_12px_30px_rgba(0,0,0,.5)] transition-all duration-300 landscape-short:bottom-1.5 landscape-short:p-1",
        !low && "backdrop-blur-md",
        hidden && "pointer-events-none translate-y-[140%] opacity-0",
      )}
    >
      {TABS.map(([id, icon, label]) => (
        <button
          type="button"
          key={id}
          data-tab={id}
          aria-current={screen === id ? "page" : undefined}
          onClick={() => onTab(id)}
          className={cx(
            "flex flex-1 flex-col items-center gap-0.5 rounded-[20px] px-1 py-[7px] text-[11px] font-medium outline-none transition-all focus-visible:ring-2 focus-visible:ring-gold landscape-short:flex-row landscape-short:justify-center landscape-short:gap-1.5 landscape-short:text-xs",
            screen === id
              ? "bg-gradient-to-b from-[#7b46ff] to-[#4b23b5] text-white shadow-[0_3px_0_#22105e]"
              : "text-cream/60",
          )}
        >
          <span
            aria-hidden
            className={cx(
              "text-[19px] leading-none landscape-short:text-base",
              screen === id && "animate-[bob_1.6s_ease-in-out_infinite]",
            )}
          >
            {icon}
          </span>
          {label}
        </button>
      ))}
    </nav>
  );
}
