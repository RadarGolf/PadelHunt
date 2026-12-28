import { redirect } from "next/navigation";
import { addDays, EVENT_KINDS, isKind, ukDay } from "@/lib/club-events";
import { Frame } from "../../frame";
import { ClubTabs, PageHead } from "../../tabs";
import { EventEditor } from "../event-form";
import { formSetup } from "../setup";

export const metadata = { title: "Add an event", robots: { index: false } };

async function NewEvent({ params, searchParams }: PageProps<"/manage/[slug]/calendar/new">) {
  const [{ slug }, q] = await Promise.all([params, searchParams]);
  const { club, props, tier } = await formSetup(slug);
  if (tier === "inactive") redirect(`/manage/${club.slug}/calendar`);
  const kind = isKind(q.kind) ? q.kind : "americano";
  const title = typeof q.title === "string" ? q.title.slice(0, 40) : "";
  return (
    <>
      <ClubTabs slug={club.slug} name={club.name} at="calendar" />
      <PageHead title="Add an event" sub="It goes on your page and in players’ calendars." />
      <EventEditor
        {...props}
        start={{
          kind,
          title: title || (isKind(q.kind) ? (EVENT_KINDS.find(([v]) => v === kind)?.[1] ?? "") : ""),
          details: "",
          day: addDays(ukDay(new Date()), 7),
          from: "19:00",
          to: "21:00",
          weekly: false,
          level: kind === "beginners" ? "beginner" : "all",
          adults: true,
          booking: "link",
          link: club.booking_url ?? "",
          price: "",
          places: "",
        }}
      />
    </>
  );
}

export default function NewEventPage(props: PageProps<"/manage/[slug]/calendar/new">) {
  return (
    <Frame>
      <NewEvent {...props} />
    </Frame>
  );
}
