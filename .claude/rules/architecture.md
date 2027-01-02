# Architecture

- The app is one client-rendered page (`features/shell/client-app.tsx`): a puzzle game app with a hidden team chat inside.
- Code is grouped by feature in `src/features/`: `shell`, `games`, `profile`, `auth`, `conversations`, `messages`, `backup`.
- Dependencies flow one way: component -> hook -> service -> Supabase. Only files in `services/` call Supabase.
- Shared game systems (loop, springs, particles, canvas, quality) live in `features/games/engine/`. Match Blast (`board-physics.ts`, `board-view.ts`) and Star Catcher (`sim.ts`, `scene.ts`) keep simulation and drawing apart; simulations never touch the DOM.
- Game rules live in pure `logic.ts` / `sim.ts` files with unit tests; progress rules in `features/profile/progress.ts`.
- Chat data is an in-memory cache (`conversations/services/chat-store.ts`): synchronous reads, writes go to Supabase. One `chat_sync()` request fills it; after that, realtime rows are merged in place (`chat-merge.ts`, pure and unit-tested) and only a new chat, a removed row or a reconnect loads everything again. It holds the latest 200 messages per chat; older ones load on scrolling up.
- Actions that need the secret key are server actions that call `requireUser` first (`lib/supabase/admin.ts`); only `loginAction` runs without it.
- Sign-in is our own: hashed codes in `credentials`, checked by `check_code`. Each member has one row in `sessions`; the browser holds its secret in an httpOnly cookie, and the server signs 5-minute ES256 tokens (`lib/jwt.ts`) carrying the session id, which `is_active()` checks. No idle time-out: a session lasts until sign-out or 30 days, and its cookie goes when the browser closes.
- Chat files are in the private bucket `chat-files`. The browser has no storage policy and cannot write the file columns of `messages`: `messages/services/file-actions.ts` checks membership, then signs upload and download URLs. Uploads run in `upload-queue.ts`, outside the chat window; `leftovers.ts` removes a member's uploads that never became a message. Previews and the viewer stay inside the panel, so the game button is never covered.
- Backup, import and reset of everything (`features/backup/`, opened from the Team sheet, where 5 taps on the title show its button) need an admin's session and their own code on every call. The browser does the work: it reads the rows in pages and writes one password-encrypted file (`backup-file.ts`); an import only adds rows, moved to existing ids by `remap.ts`. Login codes are never in a backup, so imported members come back disabled. `reset_all()` keeps only the calling admin and refuses if anything came in after the backup. Tests must never send a real reset: see `e2e/backup.spec.ts`.
- TanStack Query and Zustand are installed but unused.

## The chat must stay hidden

No visible text, route, title or error outside the private area may mention chat. The entry is 5 taps on the app name; Esc, the floating game button and the lock button all sign out and open Match Blast. Being idle or in the background does not sign out; the panel is only blurred while the page is hidden. Signing out ends the server session; a reload keeps it, and 5 taps reopen the chat without the code.
