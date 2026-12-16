import type { Metadata } from "next";
import Link from "next/link";
import { H2, LegalPage, List, OWNER, Who } from "@/components/legal";

export const metadata: Metadata = { title: "Terms of use" };

export default function Terms() {
  return (
    <LegalPage title="Terms of use">
      <Who />
      <p>
        These terms cover the PadelHunt app for iPhone and Android and this website. By making an account you agree to
        them. If you don&apos;t agree, please don&apos;t use PadelHunt.
      </p>

      <H2>Your account</H2>
      <List
        items={[
          "You need to be 13 or older to make an account.",
          "Keep your sign-in details to yourself. You're responsible for what happens on your account.",
          "One account per person. Usernames must not copy someone else or be offensive, and we may change ones that are.",
          "You can delete your account at any time in the app under Settings. This removes your clubs, coins, quests and friends for good.",
        ]}
      />

      <H2>Playing fair</H2>
      <p>
        PadelHunt is a game about visiting real padel clubs. A scan only counts when you&apos;re actually at the club. We
        check your phone&apos;s location when you scan and flag scans that look wrong.
      </p>
      <List
        items={[
          "Don't fake your location, share or photograph QR codes to scan from elsewhere, or use bots or more than one account.",
          "Don't harass other players or club staff, or post reviews that are false, abusive or about something other than the club.",
          "If we find cheating we may remove scans, XP, coins, badges and prizes, or close the account.",
        ]}
      />

      <H2>Clubs and their information</H2>
      <p>
        Club details come from the clubs themselves or their own websites. We try to keep them right, but opening times,
        prices and facilities are the club&apos;s to set and can change. Check with the club before you travel. Each
        club&apos;s own rules apply when you&apos;re there.
      </p>

      <H2>XP, coins and badges</H2>
      <p>
        XP, levels, coins and badges are part of the game. They have no cash value, can&apos;t be sold or swapped, and we
        may rebalance them (for example, how much XP a quest gives) to keep the game fair and fun.
      </p>

      <H2>Hunter Pro, prizes and codes</H2>
      <p>
        Hunter Pro is an optional paid membership: see the <Link href="/terms/hunter-pro" className="underline">Hunter Pro terms</Link>.
        Discount codes and prizes have their own rules: see <Link href="/terms/prizes" className="underline">Prizes and codes</Link>.
      </p>

      <H2>Reviews and what you post</H2>
      <p>
        You keep ownership of reviews and anything else you post, and you let us show them in PadelHunt and share them
        on our channels. Only Gold partner clubs can be reviewed. We may remove posts that break these terms.
      </p>

      <H2>The service</H2>
      <p>
        We work hard to keep PadelHunt running but can&apos;t promise it will always be available or free of mistakes.
        We may change or stop features. Nothing in these terms limits your rights as a consumer under UK law, or our
        liability for death or personal injury caused by our negligence, or for fraud.
      </p>

      <H2>Changes and contact</H2>
      <p>
        If we change these terms in a way that matters, we&apos;ll tell you in the app before the change takes effect.
        These terms are governed by the law of England and Wales. Questions: {OWNER.email}.
      </p>
    </LegalPage>
  );
}
