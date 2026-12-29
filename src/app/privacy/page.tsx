import type { Metadata } from "next";
import { H2, LegalPage, List, OWNER, Who } from "@/components/legal";

export const metadata: Metadata = { title: "Privacy policy" };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <Who />
      <p>
        {OWNER.company} is the controller of your personal data for PadelHunt. This policy explains what we collect, why,
        who we share it with and the choices you have, under UK data protection law (the UK GDPR and the Data Protection
        Act 2018).
      </p>

      <H2>What we collect</H2>
      <List
        items={[
          <><b>Account:</b> your email address, username, home town and, if you sign in with Apple or Google, the account ID they give us.</>,
          <><b>Game activity:</b> the clubs you scan and when, quests, XP, coins, badges, friends and the clubs you say you want.</>,
          <><b>Location, only when you scan:</b> your phone&apos;s location and its accuracy at the moment you scan a club&apos;s QR code, to check you&apos;re there. The map can also use your location on your phone to show nearby clubs; we don&apos;t store that.</>,
          <><b>Reviews</b> you write about clubs.</>,
          <><b>Hunter Pro:</b> whether you&apos;re a member, your plan, renewal dates and any creator code you used. Apple or Google take the payment; we never see your card.</>,
          <><b>Prizes:</b> which codes you&apos;ve been given and whether you&apos;ve marked them used, and a delivery address if you win a physical prize.</>,
          <><b>Notifications:</b> your phone&apos;s push notification token, if you turn notifications on.</>,
          <><b>Games you plan:</b> the club, day and time, who&apos;s invited, any note and any booking link you paste. Friends can see the club and day, never the time, unless you turn that off.</>,
          <><b>Days you&apos;re free:</b> the mornings, afternoons and evenings you mark. Only your friends and your crew can see them, and past days are deleted.</>,
          <><b>Club events:</b> the ones you say you&apos;re going to. If you join a club&apos;s PadelHunt list, the club sees the first name you give and whether you&apos;re coming, never your username. We ask if you&apos;re 18 or over when an event needs it, and don&apos;t keep the answer. Names are deleted 30 days after the event.</>,
          <><b>Alerts you ask for:</b> if you want to hear about free courts or new events near you, we keep how far you&apos;ll travel and a rough location, rounded to about half a mile, until you turn the alert off.</>,
          <><b>Crew games:</b> the scores your crew adds, who played, and matches against other crews. People in those crews can see them. A captain looking for a match can find your crew&apos;s name, home town and size, plus members with public profiles.</>,
          <><b>Shared game links:</b> if you open a friend&apos;s link without the app and leave a first name, we keep that name, and a random code that stops you being added twice, until 30 days after the game.</>,
          <><b>What gets used:</b> daily totals of taps, such as how many people opened a club&apos;s page or its booking link. These don&apos;t say who tapped, and you can turn yours off in Settings.</>,
          <><b>Suggested clubs, only if you say yes:</b> which clubs you opened because we suggested them, and whether you then scanned in there. We delete these after 120 days, and you can change your mind in Settings.</>,
          <><b>Crash reports, only if you say yes:</b> what went wrong in the app, which screens were open, and your phone&apos;s model and system. Never your name, email or messages.</>,
          <><b>Club staff:</b> name, email and the club details you enter, if you manage a club page.</>,
        ]}
      />

      <H2>Why we use it</H2>
      <List
        items={[
          "To run the game you signed up for: your account, scans, quests, rewards and friends (contract).",
          "To check scans are genuine and keep the game fair (legitimate interests).",
          "To take Hunter Pro and club payments and keep records the law requires (contract and legal obligation).",
          "To send notifications you've turned on, such as a club you wanted joining or a prize about to expire (consent, which you can turn off in Settings).",
          "To improve PadelHunt and show clubs their totals using overall usage figures (legitimate interests, and you can opt out in Settings).",
          "To learn whether our suggestions lead to visits, and to fix crashes (consent, which you can turn off in Settings).",
        ]}
      />

      <H2>Who we share it with</H2>
      <p>We don&apos;t sell your data. We use these services to run PadelHunt, each under a data processing agreement:</p>
      <List
        items={[
          "Supabase (database, sign-in and file storage)",
          "Vercel (this website)",
          "Expo (app updates and push notifications)",
          "RevenueCat, Apple and Google (Hunter Pro subscriptions)",
          "Stripe (club plan payments)",
          "PostHog, stored in the EU (crash reports, if you turn them on)",
          "Email and SMS providers, once we use them, to send sign-in links and messages",
        ]}
      />
      <p>
        Partner retailers get the discount codes back when they&apos;re used, but not your name or email. Clubs see
        overall numbers (scans, collectors, booking taps, how many players come back, and how many plan to visit once five or more do), first names on an event list they run, and, on public profiles, usernames. Other players see your username, home
        town, coins and badges only if your profile is public.
      </p>
      <p>
        Some of these services store data outside the UK. Where they do, they use the UK&apos;s approved safeguards, such
        as the International Data Transfer Addendum.
      </p>

      <H2>How long we keep it</H2>
      <p>
        We keep your account data until you delete your account, then remove it within 30 days, apart from payment
        records, which we keep for 6 years for tax. Location from a scan is kept with that scan so we can check it later.
      </p>

      <H2>Your rights</H2>
      <p>
        You can ask for a copy of your data, ask us to correct or delete it, object to how we use it, or ask us to limit
        it. Delete your account in the app under Settings, or email {OWNER.email}. If you&apos;re unhappy with how we
        handle your data you can complain to the Information Commissioner&apos;s Office at ico.org.uk.
      </p>

      <H2>Cookies</H2>
      <p>
        This website only uses the cookies it needs to keep you signed in. We don&apos;t use advertising cookies.
      </p>

      <H2>Children</H2>
      <p>PadelHunt is for people aged 13 and over. If you think a younger child has an account, tell us and we&apos;ll remove it.</p>
    </LegalPage>
  );
}
