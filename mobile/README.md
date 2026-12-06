# PadelHunt phone app (iPhone + Android)

Expo (SDK 58) + Expo Router. Talks straight to the live Supabase database: game rules live in Postgres
functions (`record_scan`, `send_friend_request`, `delete_my_account`…), protected by row level security.
The website (repo root) stays as the back office: admin, club dashboard, billing.

## Run it

```bash
cd mobile
npm ci
cp .env.example .env.local   # fill in the Supabase URL + publishable key (public values)
npx expo start               # scan the QR code with Expo Go
```

Checks: `npx expo lint`, `npm run typecheck`, `npm test`.

## Where things are

- `src/app/` screens (Expo Router). Tabs: Map, Quests, Friends, Me, with the raised Scan button in the middle.
- `src/app/welcome.tsx` first open; the Rookie hunt tour is `src/lib/tour.ts` + `src/ui/TabBar.tsx` (self-paced, never timed).
- `src/app/scan.tsx` camera → `src/lib/scanflow.ts` → `src/app/reveal.tsx` (coin drop, XP count-up, level up, quests, perk).
- `src/lib/data.ts` every database query. `src/lib/database.types.ts` is a copy of the website's generated types (CI checks they match).
- `assets/coins/` Blender coin renders (circle set, @1x/@2x/@3x).

## Phone previews

The **Publish app preview** GitHub Action publishes to Expo (needs the `EXPO_TOKEN` repo secret).
Store builds need Apple Developer and Google Play accounts.
