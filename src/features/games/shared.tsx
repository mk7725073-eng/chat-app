export interface GameProps {
  onFinish: (win: boolean, title: string, text: string, score: number) => void;
  restart: () => void;
  toast: (message: string) => void;
  size: number;
  setSize: (size: number) => void;
}

/** Keys that belong to a text box, an open popup or the browser, not to the game. */
export const notForGame = (e: KeyboardEvent) =>
  e.altKey ||
  e.ctrlKey ||
  e.metaKey ||
  (e.target instanceof Element &&
    !!e.target.closest("input, textarea, [role=dialog]"));

/** The numbers above a board. */
export function Stats({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="mb-4 flex justify-center gap-2.5">
      {items.map(([label, value]) => (
        <div
          key={label}
          className="flex max-w-[130px] flex-1 flex-col-reverse rounded-2xl border-2 border-gold/35 bg-gradient-to-b from-black/35 to-black/15 px-1.5 py-2 text-center"
        >
          <dt className="text-[10.5px] leading-6 uppercase tracking-wider opacity-70">
            {label}
          </dt>
          <dd className="whitespace-nowrap font-game text-[clamp(18px,5vw,23px)] font-bold text-[#ffe27a]">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Controls({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-[18px] flex flex-wrap justify-center gap-2">
      {children}
    </div>
  );
}

export function Tip({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-center text-xs opacity-65">{children}</p>;
}

/** Square board width: up to 400px, and on a landscape phone never taller than what the app bar leaves. */
export const boardSize =
  "mx-auto w-[min(100%,400px)] landscape-short:w-[min(100%,380px,calc(100dvh-80px))]";
