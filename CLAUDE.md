@AGENTS.md

# PadelHunt working rules

- Next.js here is 16.x with Cache Components on. Read `node_modules/next/dist/docs/` before using an API. Middleware is `src/proxy.ts`. `cookies()` is async. Anything reading the session must sit inside `<Suspense>`; `createClient()` in `src/lib/supabase/server.ts` already calls `await io()`.
- Every new table gets row level security and a pgTAP test in `supabase/tests/`. Private data (club contacts, phone numbers) must never be readable by `anon`.
- Every admin page and admin server action calls `requireStaff()` on the server. The proxy check is only optimistic.
- Game content (quests, badges, rewards) is data, not code.
- Only store Google `place_id`s from the Places API; club facts come from clubs or their own websites.
- After a migration: `npx supabase db reset && npm run db:types && npm run test:db`.
- Never commit `.env.local` or real keys.
