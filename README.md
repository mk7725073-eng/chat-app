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

## Supabase MCP (optional)

`.mcp.json` reads a Supabase access token from the `SUPABASE_TOKEN_AT_CHAT` environment variable. The server is read-only.
# chat-app
