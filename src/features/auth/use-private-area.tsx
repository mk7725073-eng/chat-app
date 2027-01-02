import { useCallback, useEffect, useRef, useState } from "react";
import { ChatPanel } from "@/features/conversations/components/chat-panel";
import {
  chatStore,
  useChatState,
} from "@/features/conversations/services/chat-store";
import { sfx } from "@/features/profile/sound";
import { dismissToast } from "@/features/shell/toast";
import { ChangeCodeModal } from "./components/change-code-modal";
import { LoginModal } from "./components/login-modal";
import { heartbeat, Locked, logout, resume } from "./services/auth-service";
import { useSessionHeartbeat } from "./use-session-heartbeat";

/** The hidden chat: entry taps, sign-in and panic. */
export function usePrivateArea({
  onPanic,
  say,
}: {
  onPanic: () => void;
  say: (message: string) => void;
}) {
  const [loginOpen, setLoginOpen] = useState(false);
  const [codeModal, setCodeModal] = useState<null | { forced: boolean }>(null);
  const [session, setSession] = useState(false);
  const [panel, setPanel] = useState(false);
  const [resuming, setResuming] = useState(false);
  const state = useChatState();
  const me = state.users.find((u) => u.id === state.myId);
  const taps = useRef({
    n: 0,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  });

  const panic = useCallback(() => {
    logout().catch(() => {});
    dismissToast();
    setLoginOpen(false);
    setCodeModal(null);
    setPanel(false);
    setSession(false);
    setResuming(false);
    onPanic();
  }, [onPanic]);

  /* 5 quick taps on the app name */
  const brandTap = () => {
    const t = taps.current;
    t.n++;
    clearTimeout(t.timer);
    t.timer = setTimeout(() => {
      t.n = 0;
    }, 1200);
    if (t.n < 5) return;
    t.n = 0;
    if (session) return setPanel(true);
    if (resuming) return;
    // after a reload the session may still be alive; otherwise ask for the code
    setResuming(true);
    resume()
      .then(
        (member) => (member ? enter(member.mustChange) : setLoginOpen(true)),
        (e) => {
          if (!(e instanceof Locked)) setLoginOpen(true);
        },
      )
      .finally(() => setResuming(false));
  };
  const enter = (mustChange: boolean) => {
    setLoginOpen(false);
    setSession(true);
    setPanel(true);
    if (mustChange) setCodeModal({ forced: true });
  };

  // Esc works while a session is still loading too
  const guarded = session || loginOpen || resuming;
  const hidden = useSessionHeartbeat(session, panic, heartbeat);
  const sayPrivate = useCallback(
    (message: string) => {
      if (chatStore.myId()) say(message);
    },
    [say],
  );

  /* disabled or deleted by the admin while signed in */
  const kicked = session && !!state.myId && !me?.active;
  useEffect(() => {
    if (kicked) panic();
  }, [kicked, panic]);

  /* Esc = panic. Capture phase, so dialogs cannot swallow it. */
  useEffect(() => {
    if (!guarded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") panic();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [guarded, panic]);

  /* a tap sound when something new arrives in the open panel */
  const newest = Object.values(state.messages).reduce(
    (ts, list) => Math.max(ts, list.at(-1)?.ts ?? 0),
    0,
  );
  const heard = useRef(newest);
  useEffect(() => {
    if (panel && newest > heard.current && !document.hidden) sfx("tap");
    heard.current = newest;
  }, [newest, panel]);

  const element = (
    <>
      <LoginModal
        open={loginOpen}
        onClose={() => {
          logout().catch(() => {});
          setLoginOpen(false);
        }}
        onSuccess={enter}
      />
      <ChangeCodeModal
        open={!!codeModal}
        forced={!!codeModal?.forced}
        onClose={() => setCodeModal(null)}
        onDone={() => {
          setCodeModal(null);
          sayPrivate("✅ Code badal gaya");
        }}
      />
      {session && (
        <>
          <button
            type="button"
            aria-label="Play"
            onClick={panic}
            className="fixed top-[max(14px,env(safe-area-inset-top))] right-3.5 z-[70] flex h-[54px] w-[54px] items-center justify-center rounded-full border-2 border-[#fff3c9] bg-gradient-to-br from-[#f9e5a8] via-gold to-gold-2 text-night-2 shadow-[0_0_0_4px_rgba(230,192,104,.25),0_8px_20px_rgba(0,0,0,.5)] outline-none focus-visible:ring-2 focus-visible:ring-cream max-[480px]:right-2.5 max-[480px]:h-11 max-[480px]:w-11"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-[26px] w-[26px]"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 7h12a4 4 0 0 1 4 4v3a3 3 0 0 1-5.2 2L15 14H9l-1.8 2A3 3 0 0 1 2 14v-3a4 4 0 0 1 4-4z" />
              <line x1="7" y1="10" x2="7" y2="13" />
              <line x1="5.5" y1="11.5" x2="8.5" y2="11.5" />
              <circle cx="16" cy="10.5" r=".6" fill="currentColor" />
              <circle cx="18" cy="12.5" r=".6" fill="currentColor" />
            </svg>
          </button>
          <ChatPanel
            open={panel}
            blur={hidden}
            say={sayPrivate}
            onLock={panic}
            onChangeCode={() => setCodeModal({ forced: false })}
          />
        </>
      )}
    </>
  );

  return { brandTap, element, active: session, signingIn: loginOpen };
}
