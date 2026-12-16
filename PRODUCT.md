# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Mobile-first web app at padel-hunt.vercel.app. iOS and Android apps via Expo are planned after the web launch; until they exist, the platform is web.)

## Users

- **Players (primary):** UK padel players who visit clubs and want a reason to try new ones. They use PadelHunt on their phone at the club: scan the club's QR code, see what they bagged, check quest progress, then browse the map to plan the next club. Both casual/social and competitive players; no target age range.
- **Club owners and managers:** claim their club's listing, keep details, facilities, hours and photos up to date, print the QR stand, set an optional first-scan perk, reply to reviews. Paid plans (Basic, Gold) add photos, video, a booking button and boosts.
- **Staff (Sam and admins):** run the game from /admin: quests, Quest Builder, levels, rewards, club review queue, claims, moderation. Staff use two-step sign-in.

## Product Purpose

PadelHunt turns playing padel around the UK into a collection game. Every padel club listed on Google is on the map (700+). Scanning a partner club's QR code adds it to your collection; completing quests (city, county, Chappers, monthly, sponsored) earns XP, coins and badges, and unlocks discount codes from partner retailers such as PDH Sports. Success means players visit more clubs, clubs claim and pay for their listings, and retailers sponsor quests.

## Positioning

The only UK padel club directory where visiting a club is a game: physical QR scans at the club, metal-pin badges per club, quests with real retail rewards. Ratings come only from signed-in players. It is its own brand, linked to Sam's Chappers Padel channel by association only ("Chappers Quest" and the "Chappers Rating" are minor extras, not the driver).

## Operating Context

- Players: on a phone, at or near a court, often outdoors, mid-session; the scan must be fast and the reward moment satisfying. Browsing the map and quests happens later at home.
- Clubs: desk staff and owners on desktop or phone, occasionally; printed QR stand on the desk; 4-digit desk codes against faked scans.
- Staff: desktop admin console, frequent edits to game data.
- Sharing: Instagram share prompts after big moments.

## Capabilities and Constraints

- Next.js 16 + Supabase (London) on Vercel; MapLibre map with OpenFreeMap dark style.
- Game content (quests, badges, rewards, XP, levels, coins, club badge tiers) is data, admin-tunable, never hard-coded.
- Google Places: only place_ids are stored; club facts come from clubs or their own websites.
- Club badge tiers: bronze 1st visit, silver 3rd, gold 5th. Tiered quests split XP and coins across their steps.
- Scan is the most important action: raised centre tab on phone, "Scan a club" in the desktop header.
- Hunter Pro player tier (paid) exists but launches switched off.
- Club plans: Basic £20/mo, Gold £40/mo, founding offer for the first 2 months.
- Not yet live: field-tested scanning, Resend email, Google sign-in, Stripe payments, final logo/wordmark/characters.
- Current visual design is interim: Sam plans a full design update once all features are built. Until then, design work serves function and stays consistent with what exists.
- Terminology: "bag" a club, "hunt", "quest", "pin", "partner club", "Double XP".

## Brand Commitments

- Name: PadelHunt. Not Chappers Padel branding.
- Voice: light, fun, sporty. Short and cheeky, like a mate on the next court. Real padel words (bandeja, víbora, chiquita, por tres) are part of the language. Lines like "Club bagged.", "Scan it. Bag it. Brag it."
- Approved palette and fonts (Sam, 2 Dec): electric orange #FF5F1F leads, navy, cream, ball yellow, court blue; Bowlby One, Familjen Grotesk, DM Mono. Badges are 3D metal enamel pins with the club's logo embossed.
- UI/UX influence: GeoGuessr patterns, as close as possible without looking like a copy (own colours, pins, padel court not globe).
- Logo, wordmark and four human characters come from an external designer; until then, slots stay empty rather than invented.
- All app screenshots shown to Sam use the newest iPhone size (iPhone 17 Pro).

## Evidence on Hand

- ~700 real clubs on the live map; 106 tour clubs; discovery data.
- Brand direction page (v0.3) in /mnt/project-files/padelhunt-brand/.
- 57 approved base quests (/mnt/project-files/padelhunt-quests/approved-quests.md).
- No testimonials, player numbers, retail partners signed, or press yet: do not invent any. PDH Sports is a named example, not a confirmed partner.

## Product Principles

1. The scan is the heartbeat: every screen should make the next scan easier or more rewarding.
2. Easy enough not to quit, hard enough not to over-give: rewards are tuned in data, not code.
3. Every club counts: unclaimed listings stay useful but plain, so claiming is worth it.
4. Real rewards only: discounts come from quests and partner retailers, never fake scarcity.
5. Honest ratings: only signed-in players who played there.

## Accessibility & Inclusion

WCAG 2.2 AA. No further product-specific needs identified (Sam, 5 Dec 2026).
