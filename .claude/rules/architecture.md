# Architecture

- The app is one client-rendered page (`features/shell/client-app.tsx`): a puzzle game app with a hidden team chat inside.
- Code is grouped by feature in `src/features/`: `shell`, `games`, `profile`, `auth`, `conversations`, `messages`.
- Dependencies flow one way: component -> hook -> service -> Supabase. Only files in `services/` call Supabase.
- Shared game systems (loop, springs, particles, canvas, quality) live in `features/games/engine/`. Match Blast (`board-physics.ts`, `board-view.ts`) and Star Catcher (`sim.ts`, `scene.ts`) keep simulation and drawing apart; simulations never touch the DOM.
- Game rules live in pure `logic.ts` / `sim.ts` files with unit tests; progress rules in `features/profile/progress.ts`.
- Chat data is an in-memory cache (`conversations/services/chat-store.ts`): synchronous reads, writes go to Supabase, realtime events trigger a refetch.
- Actions that need the secret key are server actions that call `requireUser` first (`lib/supabase/admin.ts`); only `loginAction` runs without it.
- Sign-in is our own: hashed codes in `credentials`, checked by `check_code`. Each member has one row in `sessions`; the browser holds its secret in an httpOnly cookie, and the server signs 5-minute ES256 tokens (`lib/jwt.ts`) carrying the session id, which `is_active()` checks. Idle time-out 5 minutes (server 6), 4 hours at most.
- TanStack Query and Zustand are installed but unused.

## The chat must stay hidden

No visible text, route, title or error outside the private area may mention chat. The entry is 5 taps on the app name; Esc, the floating game button, the lock button and auto-lock all sign out and open Match Blast. Signing out ends the server session; a reload keeps it, and 5 taps reopen the chat without the code.
