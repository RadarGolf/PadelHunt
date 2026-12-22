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

## Club data

- Seed data (local only) is the 106 Chappers tour clubs from `supabase/data/tour-clubs.json`.
  Regenerate `supabase/seed.sql` with `python3 scripts/build-seed.py`.
  Their pins start at postcode-district accuracy ("approximate").
- `/admin/clubs` imports clubs from CSV (name + postcode, or lat/lng) and has **Refine locations**,
  which moves approximate pins onto their exact postcode and links clubs to their county (postcodes.io).
- All imports go through one database function, `import_clubs`, which never duplicates a club
  and never overwrites details a club has claimed.

- **Sample content for design checks:** the "Sample club content" Action fills one unclaimed club from
  `supabase/data/sample-clubs/<club>.json` (plan, photos, logo, perk, Double XP) and can take it off again.

### Finding every UK club

`npm run discover -- --google --osm` searches Google Places ("padel", grid over the UK, auto-splitting busy
areas) and OpenStreetMap, merges duplicates, and saves the raw results to `data/discovery/` (git-ignored).
Add `--apply` (with `SUPABASE_SECRET_KEY`) to load them: existing clubs, including tour clubs with approximate pins,
are matched by Google id, OSM id, or location + distinctive name; new ones arrive unclaimed; Google results without
"padel" in the name arrive hidden for review. The **Discover clubs** GitHub Action does the same from the Actions tab.

Google Maps Platform terms: only the place id may be kept indefinitely. `google_synced_at` records when Google data
was last refreshed; facts we keep long-term should come from OpenStreetMap, the club's website, or the club itself.

## Map

MapLibre GL with OpenFreeMap's free dark style (no account or key). Set `NEXT_PUBLIC_MAP_STYLE_URL` to switch
to another style (e.g. a custom Mapbox or MapTiler style) later. Filters live in `src/app/map/filters.ts`;
facility filters come from the `facilities` table, so new ones need no code.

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
