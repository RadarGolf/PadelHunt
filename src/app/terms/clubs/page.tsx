import type { Metadata } from "next";
import { H2, LegalPage, List, OWNER } from "@/components/legal";

export const metadata: Metadata = { title: "Club plan terms" };

export default function ClubTerms() {
  return (
    <LegalPage title="Club plan terms">
      <p>
        These terms apply when a padel club (&quot;you&quot;) takes a Basic or Gold plan with {OWNER.company} to be a
        PadelHunt partner club. The person who signs up confirms they&apos;re allowed to act for the club.
      </p>

      <H2>What the plans include</H2>
      <List
        items={[
          "Basic: your club is collectable in the app, with a QR stand for reception, your details, links, logo and up to 6 photos.",
          "Gold: everything in Basic plus up to 15 photos and a video, a gold card with Featured placement in town search, a Book a court button, player reviews, the Club Crown leaderboard and Double XP weeks (3 a year).",
          "The plan page shows exactly what each plan includes when you sign up. We may improve plans; we won't take away a main feature during a period you've paid for.",
        ]}
      />

      <H2>Price and payment</H2>
      <List
        items={[
          "Plans are paid monthly or yearly by card or Direct Debit through Stripe, in advance. The price is shown before you pay.",
          "Founding deal, paid up front: clubs that join while the founding offer is open pay half price for their first 12 months. After that the plan renews at the full yearly price.",
          "Founding deal, paid monthly: the first 3 monthly payments are free, then the full monthly price is taken every month from month 4.",
          "Your card is taken when you sign up, also when nothing is due that day. You agree that we take each payment from it when it falls due.",
          `${OWNER.company} is not VAT registered yet. When it registers, VAT will be added to prices from then on, and we'll tell you at least 30 days before.`,
          "Founding plans renew automatically for another 12 months at the end of each contract year. Other plans renew at the end of each month or year. Both carry on until you stop them.",
        ]}
      />

      <H2>The 12-month contract</H2>
      <p>
        Every founding plan is a contract for at least 12 months, whichever way you pay. You can&apos;t cancel part way
        through a contract year: if you pay monthly, all the payments left in that year stay due. To leave, press
        &quot;Don&apos;t renew&quot; in Plan and billing at any time before the contract year ends. Your plan then stays
        on until the last day and nothing is taken after it. If a payment fails we&apos;ll try the card again and ask you
        to update it.
      </p>

      <H2>Cancelling other plans</H2>
      <p>
        If you&apos;re not on a founding contract, cancel any time from Plan and billing in your club dashboard. Your plan stays on until the end of the period
        you&apos;ve paid for and then your club stops being collectable. We don&apos;t refund part periods, except where
        the law requires.
      </p>

      <H2>Your content</H2>
      <p>
        You must own or have permission to use the photos, videos, logos and text you upload, including permission from
        anyone shown in them. You keep ownership and let us show them in PadelHunt and use them to promote your club and
        PadelHunt while you&apos;re a partner. We may remove content that breaks the law or our terms.
      </p>

      <H2>Reviews and rankings</H2>
      <p>
        Reviews on Gold clubs come from signed-in players. We remove reviews that break our rules, but not because they
        are negative. Town search ranks clubs by recent scans, with Gold clubs featured on top; paying doesn&apos;t buy a
        better rating.
      </p>

      <H2>The QR stand</H2>
      <p>
        Keep the QR stand where players can scan it at reception. Don&apos;t share the code online or scan for players.
        If a code leaks, we can issue a new one.
      </p>

      <H2>Ending and liability</H2>
      <p>
        We may end a plan if a club breaks these terms, with a refund for any unused paid time unless the breach is
        serious. Our total liability to a club in any year is limited to what the club paid us in that year, except where
        the law doesn&apos;t allow a limit. These terms are governed by the law of England and Wales.
      </p>
    </LegalPage>
  );
}
