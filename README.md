# PadelHunt

Hunt down every padel club in the UK. Players scan QR codes at partner clubs to collect them, complete quests and unlock rewards from partner retailers.

Plans: website plan, technical architecture and partner overview are Claude Docs shared with the team.

## Stack

- Next.js 16 (App Router, TypeScript, Tailwind) on Vercel
- Supabase: Postgres + PostGIS, Auth, Storage (London region)
- Everything game-related (quests, badges, rewards) is data in the database, edited from `/admin`

## Run it locally

Needs Node 22 and Docker.

```bash
npm install
npx supabase start          # local database, auth and email inbox
cp .env.example .env.local  # fill keys from `npx supabase status`
npx supabase db reset       # apply migrations + seed data
npm run dev                 # http://localhost:3000
```

Sign-in emails land in the local inbox at http://127.0.0.1:54324.
To make yourself an admin locally:

```sql
insert into staff_roles (user_id, role)
select id, 'admin' from auth.users where email = 'you@example.com';
```

## Checks

| Command             | What it does                                             |
| ------------------- | -------------------------------------------------------- |
| `npm run lint`      | ESLint                                                   |
| `npm run typecheck` | TypeScript, including generated route types              |
| `npm test`          | Unit tests (Vitest)                                      |
| `npm run test:db`   | Database security tests (pgTAP) against local Supabase   |
| `npm run db:types`  | Regenerate `src/lib/database.types.ts` after a migration |

CI runs all of these on every pull request.

## Layout

```
src/app/            pages and routes (admin console under /admin)
src/lib/supabase/   server, browser, service and proxy clients
src/lib/auth.ts     getUserId, requireStaff, safeNext
src/proxy.ts        refreshes the sign-in session on each request
supabase/migrations database schema, row level security
supabase/tests      pgTAP security tests
```

## Build stages

1. Foundations (this) · 2. Club data and map · 3. Claiming, partners and scanning · 4. The game · 5. Reviews and moderation · 6. Launch readiness · 7. Paid plans · 8. Phone app
