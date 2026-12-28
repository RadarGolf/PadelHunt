import { Bars, BusyTimes, Tile, WeekColumns } from "@/components/numbers";

export type ClubNumbers = {
  tier: "inactive" | "basic" | "gold";
  collectors: number;
  /** The last 30 days, then the 30 before. */
  scans: [number, number];
  new_collectors: [number, number];
  booking_taps: [number, number];
  visitors?: number;
  repeat_visitors?: number;
  taps?: Partial<Record<"club_view" | "club_directions" | "club_website" | "club_contact", number>>;
  weeks?: { week: string; scans: number }[];
  busy?: number[][];
};

/** What the club gets from PadelHunt. Totals only: a club never sees which players these are. */
export function Numbers({ numbers: x, card, title }: { numbers: ClubNumbers; card: string; title: string }) {
  if (x.tier === "inactive") return null;
  const back = x.visitors ? Math.round(((x.repeat_visitors ?? 0) / x.visitors) * 100) : 0;
  return (
    <section className={card} aria-labelledby="numbers">
      <div>
        <h2 id="numbers" className="text-xl font-bold">
          {title}
        </h2>
        <p className="text-sm text-mist">The last 30 days. Totals only, so players stay private.</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Scans" value={x.scans[0]} before={x.scans[1]} />
        <Tile label="New collectors" value={x.new_collectors[0]} before={x.new_collectors[1]} />
        <Tile label="Booking taps" value={x.booking_taps[0]} before={x.booking_taps[1]} />
        <Tile label="All collectors" value={x.collectors} note="Since you joined" />
      </dl>
      {x.tier === "gold" ? (
        <>
          <WeekColumns title="Scans each week" weeks={(x.weeks ?? []).map((w) => ({ week: w.week, value: w.scans }))} />
          <div className="grid gap-6 border-t border-cream/10 pt-5 sm:grid-cols-2">
            <div className="flex flex-col gap-3">
              <h3 className="font-semibold">Who came back</h3>
              {x.visitors ? (
                <Bars
                  of={x.visitors}
                  items={[
                    { label: "Players who scanned", value: x.visitors },
                    { label: "Had been before", value: x.repeat_visitors ?? 0, note: `${x.repeat_visitors ?? 0} (${back}%)` },
                  ]}
                />
              ) : (
                <p className="text-sm text-mist">No scans in the last 30 days yet.</p>
              )}
            </div>
            <div className="flex flex-col gap-3">
              <h3 className="font-semibold">On your page</h3>
              <Bars
                items={[
                  { label: "Page views", value: x.taps?.club_view ?? 0 },
                  { label: "Directions", value: x.taps?.club_directions ?? 0 },
                  { label: "Website", value: x.taps?.club_website ?? 0 },
                  { label: "Phone and Instagram", value: x.taps?.club_contact ?? 0 },
                ]}
              />
            </div>
          </div>
          <div className="flex flex-col gap-3 border-t border-cream/10 pt-5">
            <h3 className="font-semibold">When players scan in, over 12 weeks</h3>
            <BusyTimes busy={x.busy ?? []} />
          </div>
        </>
      ) : (
        <p className="border-t border-cream/10 pt-4 text-sm text-mist">
          Gold also shows how many players come back, scans week by week, your busiest times and what players tap.
        </p>
      )}
    </section>
  );
}
