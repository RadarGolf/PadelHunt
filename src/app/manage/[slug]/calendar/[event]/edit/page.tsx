import { notFound, redirect } from "next/navigation";
import { money, ukDay, ukTime } from "@/lib/club-events";
import { Frame } from "../../../frame";
import { ClubTabs, PageHead } from "../../../tabs";
import { EventEditor } from "../../event-form";
import { formSetup } from "../../setup";
import type { ClubEvent } from "../../types";

export const metadata = { title: "Change an event", robots: { index: false } };

async function EditEvent({ params }: Pick<PageProps<"/manage/[slug]/calendar/[event]/edit">, "params">) {
  const { slug, event } = await params;
  const { supabase, club, props } = await formSetup(slug);
  const { data, error } = await supabase.rpc("club_event", { event });
  if (error || !data) notFound();
  const e = data as unknown as ClubEvent;
  if (e.status === "off" || e.over) redirect(`/manage/${club.slug}/calendar/${e.id}`);
  const draft = e.status === "draft";
  return (
    <>
      <ClubTabs slug={club.slug} name={club.name} at="calendar" />
      <PageHead title={draft ? "Finish your event" : `Change ${e.title}`} sub={draft ? "Only your team can see it until you put it live." : "If the time moves, we’ll tell everyone who’s going."} />
      <EventEditor
        {...props}
        event={{ id: e.id, draft, doubleXp: e.double_xp }}
        start={{
          kind: e.kind,
          title: e.title,
          details: e.details ?? "",
          day: ukDay(e.starts_at),
          from: ukTime(e.starts_at),
          to: ukTime(e.ends_at),
          weekly: e.weekly,
          level: e.level,
          adults: e.adults_only,
          booking: e.booking,
          link: e.booking_url ?? club.booking_url ?? "",
          price: money(e.price_pence) ?? "",
          places: e.places ? String(e.places) : "",
        }}
      />
    </>
  );
}

export default function EditEventPage(props: PageProps<"/manage/[slug]/calendar/[event]/edit">) {
  return (
    <Frame>
      <EditEvent params={props.params} />
    </Frame>
  );
}
