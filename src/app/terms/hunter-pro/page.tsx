import type { Metadata } from "next";
import { H2, LegalPage, List, OWNER } from "@/components/legal";

export const metadata: Metadata = { title: "Hunter Pro terms" };

export default function HunterProTerms() {
  return (
    <LegalPage title="Hunter Pro terms">
      <p>
        Hunter Pro is PadelHunt&apos;s optional paid membership, sold by {OWNER.company} through the App Store and Google
        Play. These terms sit alongside our main terms of use.
      </p>

      <H2>What you get</H2>
      <List
        items={[
          "Double the XP for scans and quests.",
          "Hunter Pro quests.",
          "Partner prizes and discount codes, including the ones on the level road.",
          "Any prizes held for you from before you joined, if you join within the 30 days they're held.",
        ]}
      />
      <p>We may add, change or rebalance perks. If we take away something important, we&apos;ll tell you first.</p>

      <H2>Plans and price</H2>
      <List
        items={[
          "Monthly: £4 a month. If you join with a creator's code, your first month is free: you add your payment details when you start, and the first payment is taken when the free month ends unless you cancel before then. One free month per person.",
          "Yearly: £45 a year.",
          "The price shown in the App Store or Google Play when you buy is the one that applies, including any VAT.",
        ]}
      />

      <H2>Renewing and cancelling</H2>
      <p>
        <b>Hunter Pro renews automatically</b> at the end of each month or year until you cancel. Cancel at least 24
        hours before the renewal date to avoid the next payment. You manage and cancel it in your App Store or Google
        Play subscription settings (the app has a link to them). When you cancel, you keep Pro until the end of the
        period you&apos;ve paid for.
      </p>
      <p>
        If we raise the price, Apple or Google will tell you in advance, and you can cancel before it applies.
      </p>

      <H2>Refunds</H2>
      <p>
        Payments are taken by Apple or Google, so refunds follow their rules: ask them through your purchase history. By
        starting Hunter Pro you ask for it to begin straight away. Your statutory rights are not affected.
      </p>

      <H2>Promo and creator codes</H2>
      <p>
        Some partners and creators have codes that give a discount, such as money off your first year. Each code&apos;s
        offer is shown before you buy. Codes can&apos;t be swapped for cash, and we may end a code at any time without
        affecting anyone who has already used it. The creator whose code you used may be paid a fee by us.
      </p>

      <H2>When Pro ends</H2>
      <p>
        When Hunter Pro ends, the extra XP stops but you keep everything you&apos;ve already earned, including codes you
        were given. New prizes are held for 30 days as for any free player. We may end Hunter Pro for cheating under our
        terms of use.
      </p>
    </LegalPage>
  );
}
