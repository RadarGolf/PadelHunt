import { redirect } from "next/navigation";
import { addDays, ukDay, ukTime } from "@/lib/club-events";
import { requireClubAccess } from "@/lib/manage";
import { Frame } from "../../frame";
import { ClubTabs, PageHead } from "../../tabs";
import { CourtForm } from "./court-form";

export const metadata = { title: "Post a free court", robots: { index: false } };

async function Court({ params }: Pick<PageProps<"/manage/[slug]/calendar/court">, "params">) {
  const { slug } = await params;
  const { supabase, club } = await requireClubAccess(slug);
  const { data: tier } = await supabase.rpc("club_tier", { target_club: club.id });
  if (!tier || tier === "inactive") redirect(`/manage/${club.slug}/calendar`);
  const today = ukDay(new Date());
  // The next evening slot that hasn't started: tonight if there's time, otherwise tomorrow.
  const hour = Number(ukTime(new Date().toISOString()).slice(0, 2)) + 1;
  const tonight = hour <= 21;
  return (
    <>
      <ClubTabs slug={club.slug} name={club.name} at="calendar" />
      <PageHead title="Post a free court" sub="Nearby players who asked for alerts will hear about it." />
      <CourtForm slug={club.slug} today={today} tomorrow={addDays(today, 1)} start={{ day: tonight ? today : addDays(today, 1), time: `${tonight ? Math.max(hour, 18) : 18}:00` }} price={club.price_from_pence != null ? `£${club.price_from_pence / 100}` : ""} link={club.booking_url ?? ""} />
    </>
  );
}

export default function CourtPage(props: PageProps<"/manage/[slug]/calendar/court">) {
  return (
    <Frame>
      <Court params={props.params} />
    </Frame>
  );
}
