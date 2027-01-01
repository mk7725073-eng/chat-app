# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

The app users see is **Puzzle Kingdom**: four browser games with coins, levels and achievements. Hidden inside is a private real-time team chat. It is standalone: it shares no code, database or users with the O2D or ERP projects in the parent workspace. Ported from the Vite project "AT_Jwellary_Puzzle".

## Commands

- `npm run dev`: dev server (the O2D frontend also uses port 3000; use `npm run dev -- -p 3001` if it is running)
- `npm run build`, `npm run typecheck`
- `npm run lint`, `npm run format` (Biome)
- `npm run seed`: first admin (and demo team) on an empty database; see `scripts/seed.mjs`
- `npm test`, or one file: `npx vitest run path/to/file.test.ts`
- `npm run test:e2e`: browser tests (Playwright, `e2e/`) against the real Supabase project; one file: `npm run test:e2e -- auth`

## Stack

Next.js App Router, TypeScript, Tailwind, React Aria Components, react-hook-form + Zod (BoardUI is installed but the screens use the original app's own styling, see `docs/design/design.md`), Supabase (Postgres, Realtime) with no separate backend server. Supabase Auth is not used: sign-in is our own.

## Architecture and rules

See `.claude/rules/`. Supabase clients are in `src/lib/supabase/` (`client.ts` for the browser, `admin.ts` for server actions). The schema is `supabase/migrations/`; environment variables are validated in `src/lib/env.ts` and listed in `.env.example`.

Third-party skills in `.claude/skills/`: `boardui` (BoardUI/boardui 8190cb4) and `stageshow` (benjitaylor/skills 299140f). Do not edit them; lint, typecheck and tests skip them.

## Testing

The browser-testing rule in `../CLAUDE.md` applies. Its login-seeding steps and test accounts are for the O2D app, not this one.

There is no separate test database. Test only with members whose Player ID starts with `zztest-`: `e2e/support/team.ts` makes and removes them. Never sign in as, change or delete a real member.
