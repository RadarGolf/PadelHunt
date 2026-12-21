# Journey run 2026-12-21T14:06:18.290Z

157 checks, 1 failed


## Set-up
- ok admin signed in with two-step
- NOTE clubs used: `{"gold":"pure-padel-manchester","basic":"club-de-padel","free":"the-carbon-padel-club"}`

## Club journey: Gold club through an invite link
- ok invite link page loads for a logged-out visitor
- ok invite email owner joins straight away (no review)
- ok a used invite can't be reused by someone else
- ok owner picks Gold yearly
- NOTE founding deal applied: `{"tier":"gold","billing":"year","founding":true}`
- ok club is not collectable until paid
- ok payment makes the club a collectable partner
- ok payment creates a QR code
- ok club tier reads gold
- ok owner saves club details
- ok owner can't edit another club
- ok owner can't change staff-only fields
- ok owner saves facilities
- ok owner saves opening hours
- ok owner saves a perk
- **FAIL** club media upload works (storage upload policy): `storage.objects insert policy counts storage.objects inside its own policy: Postgres stops it with 'infinite recursion detected in policy for relation objects', so every club photo, logo and video upload fails`
- NOTE applied a LOCAL stand-in fix for the upload policy to carry on testing (not in the code)
- ok photo 1 uploaded and registered
- ok photo 2 uploaded and registered
- ok photo 3 uploaded and registered
- ok Gold club uploads an upright tour video
- ok owner can't upload into another club's folder
- ok Gold club starts a Double XP week
- ok Gold club sets a Crown prize
- ok prize starts this month (none was running)

## Club journey: Basic club through a claim
- ok manager submits a claim
- ok logged-out visitors can't read club contact details
- ok players can't read other people's claims
- ok admin approves the claim
- ok manager is now the club owner
- ok Basic club is collectable after paying
- ok Basic club can't start Double XP (Gold only)
- ok Basic club can't set a Crown prize (Gold only)
- ok Basic club can't add a video (Gold only)

## Club data reaching the app
- ok Gold and Basic show as partner pins on the map
- ok free club shows as a grey (not partner) pin
- ok map pin knows the club has a perk
- NOTE map pin fields: `["id","slug","name","status","partner_status","on_chappers_tour","chappers_rating","town","location_precision","has_booking","indoor_courts","outdoor_courts","total_courts","lat","lng","facilities","areas","has_perk","in_quest","review_count","player_score"]`
- NOTE club_cards (map card data) sample: `{"club_id":3,"tier":"gold","logo_path":null,"photos":[{"path":"3/photo/6a7c8cfc-f3a5-4bae-a680-85ca691ada51.png","width":1600,"height":1200},{"path":"3/photo/1cf2c61e-6669-4e33-a428-ba8c1b631d19.png","width":1600,"height":1200},{"path":"3/photo/97e13e1e-f5c2-4e45-83fe-948f5fbe4398.png","width":1600,"height":1200}],"booking_url":"https://playtomic.io/goldclub"}`
- ok app club page reads details, price, phone and facilities
- ok app hero gets 3 photos and the video (with size and length)
- ok opening hours are public
- ok Double XP week shows on the map and club page
- NOTE public_phone is readable by anyone for every club (by design: the club chose to show it): `{"public_phone":null}`

## Player journey: sign up, username, home town
- ok new player gets a profile row on sign-up
- NOTE profile on sign-up: `{"handle":null,"is_public":true,"home_area_id":null}`
- ok player saves username, hunter body and home town
- ok usernames are unique (case-insensitive)
- ok player can make their profile private
- ok player can't edit someone else's profile
- ok home town search finds Manchester

## Player journey: friends
- ok friend joins through an invite code
- NOTE accept_invite result: `ace_amy`
- ok friend request by username
- ok friend request accepted
- ok both friends listed for ace_amy
- NOTE friend request to a private player: `sent`

## Player journey: wanting a club that isn't on PadelHunt yet
- ok player taps I want to collect this
- ok want count goes up

## Player journey: scanning
- ok first scan at a club bags it
- ok first scan during Double XP pays 2 × 100 XP
- NOTE XP shown on the reveal includes quest XP finished by the same scan: `600`
- ok scan result shows the club perk
- NOTE first scan result: `{"xp":600,"pro":false,"club":"Pure Padel Manchester","perk":{"title":"Free ball tube","details":"Show your pass at the desk"},"coins":200,"level":3,"steps":[],"prizes":[],"result":"collected","flagged":false,"level_up":3,"completed":[{"slug":"fresh-paint","badge":"Fresh Paint","title":"Fresh Paint","reward":null,"cadence":"permanent","badge_tier":"bronze","reward_result":null},{"slug":"first-footer","badge":"First Footer","title":"First Footer","reward":null,"cadence":"permanent","badge_tier":"b`
- ok second scan the same day is refused politely
- ok scan from 1 km away asks for the desk code
- ok club desk confirms the code and the scan counts
- ok desk-confirmed scan earns the same XP (Double XP week)
- ok wrong QR code is rejected
- ok free club can't be scanned
- ok no location → desk code
- ok logged-out scan is refused
- ok player bags the Basic club too
- ok Basic first-visit perk shows on the first scan
- ok flagged travel check didn't trip (3 km apart, same day)
- ok 5 visits makes a gold coin
- ok 4 visits is silver (silver at 3, gold at 5)
- NOTE ace_amy after 5 visits + 1 new club: `{"xp":3530,"level":7,"coins":700}`
- ok XP adds up: 200 first + 4 repeat visits at 2 × 10 + 100 Basic first + quest XP
- ok levelling gave coins
- NOTE quests completed by ace_amy: `["Double Header","Weekend Warrior","Local Hero","Town Takeover","Rain or Shine","Fresh Paint","Tag Team","First Footer","First Bag"]`
- ok quest progress moves with scans

## Feed, leaderboards and the Club Crown
- ok friend's scans show in the friends feed
- ok private player is hidden from the town feed
- ok town visits leaderboard ranks the hunters
- ok private player is hidden from leaderboards
- NOTE town leaderboard (visits, month): `["ace_amy:6","bandeja_ben:4","chiquita_cat:4","dropshot_dan:2"]`
- ok Crown board is monthly
- ok Crown leader is ace_amy (5 days)
- ok private player (6 days) is left off the Crown board
- NOTE private player would have led the Crown: what happens at month end is checked below: `quiet_quinn has 6 days`
- ok tie at 4 goes to whoever got there first
- ok Crown board shows the club's prize
- ok player sees their own place and gap
- ok Basic club has no Crown
- ok podium pictures never include a private player
- ok ace_amy holds the Crown right now (Me page)

## Reviews (Gold clubs only)
- ok player who scanned can review a Gold club
- NOTE review result: `{"id":1,"club":"Pure Padel Manchester","status":"live","hold_reason":null,"verified_visit":true}`
- ok second review
- ok Basic club can't be reviewed
- ok player who never scanned can't review
- NOTE review with a link: `{"id":3,"club":"Pure Padel Manchester","status":"held","hold_reason":"link","verified_visit":true}`
- NOTE review summary (anyone): `{"count":2,"stars":[1,0,1,0,0],"average":4,"replied":0}`
- ok review summary counts live reviews
- ok club replies to a review
- ok reply shows under the review in the app
- ok reviews show a username, not an email
- NOTE player reports a review: `reported`

## Perk passes and Rewards
- ok Gold perk pass is ready today
- ok Basic first-visit perk pass is ready on the first-visit day
- NOTE dropshot_dan passes (scanned Gold today? only if today is one of his days): `{"later":[],"ready":[{"at":"2026-12-21T14:06:12.860787+00:00","club":"Pure Padel Manchester","kind":"perk","plan":"gold","slug":"pure-padel-manchester","title":"Free ball tube","details":"Show your pass at the desk"}]}`

## Player reports a problem with a club page
- ok player sends a report
- ok logged-out visitors can't send reports
- ok club can't read raw reports (who sent them stays private)
- ok moderator sees the report in Admin
- ok moderator sends it to the club
- ok club sees the to-do on its dashboard
- ok to-do doesn't say who reported it
- ok club ticks it off
- ok reporter is told it's fixed
- ok report spam is rate limited (5 a day)

## Crown push notifications
- NOTE nudges on the 15th at 17:30: `{"created":8,"rows":[["crown_on_board",null],["crown_on_board",null],["crown_on_board",null],["crown_on_board",null],["crown_nudge","mid"],["crown_nudge","mid"],["crown_nudge","mid"],["crown_nudge","mid"]]}`
- ok top-10 hunters get a mid-month nudge
- ok private player still gets their own nudges? (shown as a note)
- NOTE crown nudge push text: `{"url":"/club/pure-padel-manchester/crown","body":"You're 3rd at Pure Padel Manchester, level with bandeja_ben. One scan puts you ahead.","title":"Halfway through the month"}`
- ok running the cron again sends nothing twice
- ok no nudges at night
- ok player can switch Crown alerts off
- NOTE final-week nudges sent: `3`
- ok switched-off player gets no more Crown nudges
- ok every notification so far has push wording

## Month end: Crown winner, coin and prize pass
- NOTE award_crowns(): `1`
- ok Gold club gets a winner
- ok winner is ace_amy, not the private player with more days
- ok winner's prize is copied from the club's prize
- ok Basic club gets no winner
- ok awarding twice doesn't duplicate
- ok app opens the win screen for the winner
- NOTE win screen data: `{"id":1,"club":"Pure Padel Manchester","slug":"pure-padel-manchester","town":"Manchester","month":"2026-11-01","prize":{"kind":"wallet_credit","title":"£20 Playtomic credit","details":"Added within a week"},"margin":1,"visits":5,"runner_up":"bandeja_ben","wins_here":1,"prize_until":"2027-01-01T00:00:00+00:00","prize_given_at":null}`
- ok win screen has club, visits and runner-up
- ok win screen shows once
- ok another player can't open someone's win
- ok Crown coin added to the winner's collection
- ok prize pass appears in Rewards > Passes
- ok winner gets a crown_won notification
- ok club dashboard lists the winner
- ok club marks the prize as given
- ok prize pass disappears once given
- ok another club can't touch this prize
- ok new month starts empty
- ok past holders list shows last month's winner
- ok club's prize carries on into the new month
- NOTE club changes the prize mid-month: `{"now":{"kind":"wallet_credit","title":"£20 Playtomic credit","details":"Added within a week"},"next":{"kind":"free_hour","title":"Free court hour","details":null},"starts":"2027-01-01"}`
- ok running month keeps the promised prize
- NOTE Crowns leaderboard straight after month end (all time): `{"me":{"rank":1,"score":0,"ranked":true,"to_next":null,"next_handle":null},"area":"Manchester","rows":[{"me":true,"name":null,"rank":1,"score":0,"handle":"ace_amy"}],"scope":"town","metric":"crowns","period":"all","players":1}`
- NOTE Me page 'Your crowns' straight after winning last month: `[]`

## A wanted club joins
- ok player who wanted it is told it joined
- ok cancelled plan greys the club out again

## Gold club drops to Basic
- ok Crown hidden after downgrade
- ok video hidden after downgrade
- NOTE passes after downgrade: `[]`
- ok reviews closed after downgrade
- NOTE Double XP week still live after downgrade to Basic?: `true`

## Hunter Pro XP
- ok staff gives a player Pro
- NOTE Pro first scan at Basic: `{"result":"collected","xp":2400}`
- ok Pro earns 1.5 × on a new club (150 XP)

## Coins and the shop
- NOTE shop_state: `["items","enabled","can_shop","featured","products","pence_per_100"]`
- NOTE free player tries to buy: `{"result":"not_pro"}`
- NOTE Pro player buys: `{"coins":550,"result":"bought"}`
- ok buying an item spends coins and adds it to the wardrobe

## Admin and privacy
- NOTE moderator keeps a reported review: `ok`
- ok players can't use staff actions
- ok club owners can't use staff actions
- ok logged-out can't read club_reports
- ok logged-out can't read crown_winners
- ok logged-out can't read push_prefs
- ok logged-out can't read player_notifications
- ok logged-out can't read scans
- ok logged-out can't read club_contacts
- ok logged-out can't read club_subscriptions
- ok logged-out can't read club_claims
- ok logged-out can't read staff_roles
- ok logged-out can't read scan_requests
- ok logged-out can't read xp_events
- ok player can't read another player's notifications
- NOTE can a player read a friend's raw scans (with distance/GPS accuracy)?: `{"rows":0}`
- ok a club can't see another club's billing

## Delete account
- ok player deletes their account
- ok their scans and profile are gone
- ok their login is gone
