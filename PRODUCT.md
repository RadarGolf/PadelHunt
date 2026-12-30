# Product

<!-- impeccable:product-schema 1 -->

## Platform

ios, android

(Players use the PadelHunt iPhone and Android app, built with Expo in `mobile/`. The website is the back office only: admin console, Quest Builder, the club dashboard, club sign-up and billing, legal pages and a "Get the app" page. The old player web screens are stripped last, after the app launches.)

## Users

- **Players (primary):** UK padel players who visit clubs and want a reason to try new ones. They use the app at the club: scan the club's QR code, watch what they bagged, check quest progress, then browse the map to plan the next club. Both casual/social and competitive players; no target age range.
- **Club owners and managers:** claim their club from a personal invite link, pick a plan (Basic or Gold), pay by Stripe, then keep details, photos, video and booking link up to date from the club dashboard on the web.
- **Staff (Sam and admins):** run the game from /admin: quests, Quest Builder, levels, rewards and code pools, club review queue, invites, players, moderation. Staff use two-step sign-in.

## Product Purpose

PadelHunt turns playing padel around the UK into a collection game. Every padel club listed on Google is on the map. Only clubs on a paid plan (Basic or Gold) have a QR sign and can be collected. Scans and quests earn XP, coins and metal coins; Hunter Pro players also get one-use prizes from the partner retailer at set levels. Success means players visit more clubs, clubs pay for their plan, and players upgrade to Hunter Pro.

## Positioning

The only UK padel app where visiting a club is a game: physical QR scans at the club, collectable metal coins per club and quest, quests with real retail prizes. It is its own brand. Chappers is the face of PadelHunt (like Steven Bartlett and DOAC), but the two never share a name, logo or branding.

## Operating Context

- Players: on a phone, at or near a court, often outdoors, mid-session; the scan must be fast and the reveal satisfying. Browsing the map and quests happens later at home.
- Clubs: desk staff and owners on desktop or phone, occasionally; printed QR stand on the desk.
- Staff: desktop admin console, frequent edits to game data.
- Sharing: Instagram share prompts after big moments.

## Capabilities and Constraints

- Expo app (iOS + Android) talking to Supabase (London) RPCs; Next.js 16 back office on Vercel.
- Game content (quests, badges, rewards, XP, levels, coins, prizes, club tiers) is data, admin-tunable, never hard-coded.
- Google Places: only place_ids are stored; club facts come from clubs or their own websites.
- Scan is the most important action: raised centre tab. Scans count within 100 m of the club, once a day per club.
- Hunter Pro: £4 a month or £45 a year (a creator's code gives the first month free, card taken), auto-renew on, bought in the app through Apple or Google. Pro gives 2x XP, Pro-only quests and the level prizes. Free players play the whole game; a prize they miss is held for 30 days, with reminders a week, a day and 2 hours before it goes.
- Club plans: Basic £25/mo, Gold £50/mo. Founding clubs sign a 12-month contract that renews yearly, card always taken at sign-up: pay up front for half price in year 1 (Basic £150, Gold £300), or pay monthly with the first 3 months free (£225 / £450 in year 1). Full price from year 2. Clubs keep the price they joined at; rises apply to new clubs only. Sales commission is £15 for a founding Basic club and £30 for Gold, whichever way they pay (monthly clubs: when the first payment lands in month 4). Founding Flagship (invite-only, admins give it on a club's invite link): Gold free for year 1 with the card saved, then £600 a year; only that club and admins can see it. Gold adds more photos, video, featured placement, reviews, the Club Crown and Double XP weeks.
- Owner company: PRJCT PDL (Sam's business). The brand players see is PadelHunt.
- Motion is slick and calm: fades, small rises, no bounces or springs anywhere.
- Terminology: "bag" a club, "hunt", "quest", "coin", "Hunter Pro", "Double XP".

## Brand Commitments

- Name: PadelHunt.
- Voice: light, fun, sporty. Short and cheeky, like a mate on the next court. Lines like "Club bagged."
- Palette (Sam, 5 Dec): orange #E85002, black #000000, white #F9F9F9, greys #A7A7A7 / #646464 / #333333, gradient #000000 → #C10801 → #F16001 → #D9C3AB. Black text on orange (white on orange fails contrast).
- Fonts: Bowlby One, Familjen Grotesk, DM Mono. Logo: slanted "PH" cut from an orange circle; Michroma wordmark.
- Coins: metal (bronze, silver, gold) club and quest coins rendered in Blender.
- UI/UX influence: GeoGuessr patterns, without looking like a copy.
- No widows in any design or doc: never leave one or two words alone on a last line.
- App screenshots use the newest iPhone size.

## Evidence on Hand

- ~700 real clubs on the live map; 57 approved base quests; quest coin art.
- No testimonials, player numbers, signed retail partners or press yet: do not invent any. Everything Padel is the first-choice retail partner, not yet signed.

## Product Principles

1. The scan is the heartbeat: every screen should make the next scan easier or more rewarding.
2. Easy enough not to quit, hard enough not to over-give: rewards are tuned in data, not code.
3. Only paying clubs are collectable; the rest stay on the map, plain, with a "want this club" tally.
4. Real rewards only: prizes come from partner retailers, never fake scarcity.
5. Self-paced: walkthroughs and reveals move when the player taps, never on a timer.

## Accessibility & Inclusion

WCAG 2.2 AA. No further product-specific needs identified (Sam, 5 Dec 2026). Reduce Motion is honoured.
