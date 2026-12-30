import { redirect } from "next/navigation";
import { Suspense } from "react";
import { gbp, quote, type Billing, type PlanTier } from "@/lib/club-join";
import { getInvite, getPlanPrices } from "@/lib/club-join-data";
import { stripeConfigured } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";
import { DeadLink, JoinHeader } from "../../ui";
import { FlagshipPlan, PlanPicker, type Prices } from "./picker";

export const metadata = { title: "Pick a plan", robots: { index: false, follow: false } };

async function Plan({ params }: { params: PageProps<"/join/[token]/plan">["params"] }) {
  const { token } = await params;
  const invite = await getInvite(token);
  if (!invite) return <DeadLink state="missing" />;
  if (!invite.member) redirect(`/join/${token}/account`);
  if (invite.club.tier !== "inactive") redirect(`/manage/${invite.club.slug}`);

  const raw = await getPlanPrices(await createClient());
  const line = (tier: PlanTier, billing: Billing) => {
    const q = quote(tier, billing, raw, invite.founding_open);
    if (billing === "month")
      return q.founding
        ? { big: gbp(0), unit: `for ${q.freeMonths} months`, small: `Then ${gbp(q.renews)} a month. ${gbp(q.yearOne)} in all for year one.` }
        : { big: gbp(q.today), unit: "a month", small: "Billed monthly." };
    return q.founding
      ? { big: gbp(q.today), unit: "for year one", small: `Half price, paid today. Then ${gbp(q.renews)} a year.` }
      : { big: gbp(q.today), unit: "a year", small: `${gbp(q.perMonthToday)} a month, billed yearly.` };
  };
  const prices: Prices = {
    basic: { year: line("basic", "year"), month: line("basic", "month") },
    gold: { year: line("gold", "year"), month: line("gold", "month") },
  };
  return (
    <main className="mx-auto w-full max-w-[1160px] px-6 pt-10 pb-14">
      {invite.flagship ? (
        <FlagshipPlan token={token} slug={invite.club.slug} renews={gbp(quote("gold", "year", raw, false).full)} stripeOn={stripeConfigured()} />
      ) : (
        <PlanPicker token={token} slug={invite.club.slug} prices={prices} foundingOpen={invite.founding_open} stripeOn={stripeConfigured()} />
      )}
    </main>
  );
}

export default function PlanPage(props: PageProps<"/join/[token]/plan">) {
  return (
    <>
      <JoinHeader step={1} />
      <Suspense fallback={<p className="px-6 py-16 text-mist">Loading plans…</p>}>
        <Plan params={props.params} />
      </Suspense>
    </>
  );
}
