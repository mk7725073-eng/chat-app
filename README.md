# Puzzle Kingdom

Four puzzle games (Next.js), with a private team chat hidden inside (Supabase).

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in all values.
3. Apply `supabase/migrations/` to the Supabase project and turn off public sign-ups.
4. `SEED_ADMIN_CODE='...' npm run seed` (add `SEED_DEMO=1` for a demo team)
5. `npm run dev -- -p 3001`

## Scripts

`dev`, `build`, `lint`, `format`, `typecheck`, `test`, `test:e2e`, `seed`.

`test:e2e` needs `npx playwright install chromium webkit` once. It runs against the Supabase project in `.env.local` with throwaway `zztest-` members, who show up in the team list while it runs.

## Hidden chat

Tap the app name 5 times to sign in. Esc, the floating game button or the lock button closes it at once. Otherwise the sign-in lasts until the browser is closed; after a reload, 5 taps open it again without the code.

## Backup and reset

For backup, import and reset, an admin opens the team list (👥) and taps its title, "Team members", 5 times quickly: the button "Backup, import aur reset" appears at the top, and is hidden again after leaving the list. A reset deletes every chat, file and member except that admin, after offering a backup, and can add four test members with sample messages. The backup is one `.pkb` file; without its password it cannot be opened. After an import, give each returned member a new code in the team list.

## Supabase MCP (optional)

`.mcp.json` reads a Supabase access token from the `SUPABASE_TOKEN_AT_CHAT` environment variable. The server is read-only.
# chat-app
