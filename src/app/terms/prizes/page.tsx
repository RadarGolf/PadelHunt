import type { Metadata } from "next";
import { H2, LegalPage, List, OWNER } from "@/components/legal";

export const metadata: Metadata = { title: "Prizes and codes" };

export default function PrizeRules() {
  return (
    <LegalPage title="Prizes and codes">
      <p>
        PadelHunt gives prizes for reaching levels and finishing quests, such as discount codes or free items from partner
        padel shops. These rules apply to all of them. Each prize may also have its own details, shown with it in the
        app.
      </p>

      <H2>How prizes are earned</H2>
      <List
        items={[
          "Prizes are earned by playing, not by chance: everyone who meets a prize's goal gets it while stocks last.",
          "Partner codes are a Hunter Pro perk. If you're not a member when you earn one, we hold it for you for 30 days. Join Hunter Pro in that time and it's yours. We remind you a week, a day and 2 hours before a held prize goes.",
          "Some prizes are limited in number. If they run out, we'll tell you in the app and try to offer something similar.",
        ]}
      />

      <H2>Using codes</H2>
      <List
        items={[
          "Each code is for you only and works once.",
          "Codes are used at the partner's shop under their terms, which can include minimum spends and dates. The partner fulfils the order, not PadelHunt.",
          "A code may have an expiry date, shown in Rewards. Expired codes can't be replaced.",
          "Prizes can't be swapped for cash or other prizes.",
        ]}
      />

      <H2>Physical prizes</H2>
      <p>
        For a prize we post to you, we ask for a UK delivery address in the app. We only use it to send that prize.
      </p>

      <H2>Fair play</H2>
      <p>
        Prizes won by cheating (for example faked scans or extra accounts) are cancelled, and we may ask the partner not to
        honour codes already given.
      </p>

      <H2>Who runs the prizes</H2>
      <p>
        {OWNER.company}, {OWNER.address}. Partners pay for their own prizes. Questions: {OWNER.email}.
      </p>
    </LegalPage>
  );
}
