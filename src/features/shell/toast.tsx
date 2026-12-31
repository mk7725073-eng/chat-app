import { useSyncExternalStore } from "react";
import { cx } from "@/utils/cx";

/* One short message at a time, shown in a pill. */
let message = "";
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function show(next: string) {
  message = next;
  for (const l of listeners) l();
}

export function say(next: string) {
  clearTimeout(timer);
  show(next);
  timer = setTimeout(() => show(""), 2400);
}

export function dismissToast() {
  clearTimeout(timer);
  show("");
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function Toast({ bottom }: { bottom: boolean }) {
  const text = useSyncExternalStore(
    subscribe,
    () => message,
    () => "",
  );
  return (
    <output
      className={cx(
        "pointer-events-none fixed left-1/2 z-[120] max-w-[92vw] -translate-x-1/2 truncate rounded-2xl border-[1.5px] border-gold bg-gradient-to-br from-[#fffaf0] to-[#f3dfb0] px-[18px] py-2.5 text-sm font-semibold text-night-2 shadow-[0_12px_30px_rgba(0,0,0,.4)] transition-all duration-300",
        bottom
          ? "bottom-[calc(max(16px,env(safe-area-inset-bottom))+8px)]"
          : "top-[calc(max(10px,env(safe-area-inset-top))+64px)]",
        text
          ? "opacity-100"
          : cx("opacity-0", bottom ? "translate-y-5" : "-translate-y-5"),
      )}
    >
      {text}
    </output>
  );
}
