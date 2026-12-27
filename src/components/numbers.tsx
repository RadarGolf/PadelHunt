/** Small, plain charts for the club dashboard and Admin. Every number is also there as text. */

const n = (v: number) => v.toLocaleString("en-GB");
const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** One headline number, and what it was in the 30 days before that. */
export function Tile({ label, value, before, note }: { label: string; value: number | string; before?: number; note?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-cream/10 p-4">
      <dt className="text-sm text-cream/70">{label}</dt>
      <dd className="text-3xl font-bold tabular-nums">{typeof value === "number" ? n(value) : value}</dd>
      {(before !== undefined || note) && (
        <dd className="text-sm text-balance text-cream/60">{note ?? `Was ${n(before!)} before`}</dd>
      )}
    </div>
  );
}

/** One column a week, with the number on hover and every week in a table underneath. */
export function WeekColumns({ title, weeks }: { title: string; weeks: { week: string; value: number }[] }) {
  const top = Math.max(1, ...weeks.map((w) => w.value));
  const best = weeks.findLastIndex((w) => w.value === top);
  return (
    <figure className="flex min-w-0 flex-col gap-3">
      <figcaption className="font-semibold">{title}</figcaption>
      <div className="flex h-32 items-end border-b border-cream/20 pt-6" aria-hidden>
        {weeks.map((w, i) => (
          <div key={w.week} className="group relative flex h-full flex-1 items-end justify-center px-px">
            <div
              className="w-full max-w-6 rounded-t bg-brand-400 transition-opacity group-hover:opacity-75"
              style={{ height: w.value ? `max(3px, ${(w.value / top) * 100}%)` : 0 }}
            />
            {i === best && w.value > 0 && (
              <span className="absolute text-xs tabular-nums text-cream/80 group-hover:hidden" style={{ bottom: `calc(${(w.value / top) * 100}% + 4px)` }}>
                {n(w.value)}
              </span>
            )}
            <span
              className={`pointer-events-none absolute bottom-full z-10 -mb-6 hidden rounded-lg border border-cream/20 bg-black px-2 py-1 text-xs whitespace-nowrap text-cream group-hover:block ${
                i < 3 ? "left-0" : i > weeks.length - 4 ? "right-0" : ""
              }`}
            >
              {n(w.value)}, week of {shortDay(w.week)}
            </span>
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs text-cream/60" aria-hidden>
        <span>{weeks[0] && shortDay(weeks[0].week)}</span>
        <span>This week</span>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-cream/70">See every week</summary>
        <table className="mt-2 w-full">
          <thead className="sr-only">
            <tr>
              <th scope="col">Week starting</th>
              <th scope="col">{title}</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.week} className="border-t border-cream/10">
                <th scope="row" className="py-1 text-left font-normal text-cream/70">
                  {shortDay(w.week)}
                </th>
                <td className="py-1 text-right tabular-nums">{n(w.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** A list of things with a bar each, all against the same top number. */
export function Bars({ items, of }: { items: { label: string; value: number; note?: string }[]; of?: number }) {
  const top = Math.max(1, of ?? 0, ...items.map((i) => i.value));
  return (
    <ul className="flex flex-col gap-3 text-sm">
      {items.map((i) => (
        <li key={i.label} className="flex flex-col gap-1.5">
          <span className="flex justify-between gap-3">
            <span className="text-cream/80">{i.label}</span>
            <span className="text-right tabular-nums">{i.note ?? n(i.value)}</span>
          </span>
          <span className="h-2 overflow-hidden rounded-r bg-cream/10" aria-hidden>
            <span className="block h-2 rounded-r bg-brand-400" style={{ width: `${(i.value / top) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TIMES = ["Before noon", "Noon to 5pm", "After 5pm"];

/** When people come: a week across, three parts of the day down, stronger orange for busier. */
export function BusyTimes({ busy }: { busy: number[][] }) {
  const top = Math.max(1, ...busy.flat());
  return (
    <table className="w-full table-fixed border-separate border-spacing-0.5 text-center text-sm">
      <thead>
        <tr>
          <td className="w-24" />
          {DAYS.map((d) => (
            <th key={d} scope="col" className="pb-1 text-xs font-normal text-cream/70">
              {d}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {TIMES.map((t, row) => (
          <tr key={t}>
            <th scope="row" className="pr-2 text-left text-xs font-normal text-cream/70">
              {t}
            </th>
            {DAYS.map((d, day) => {
              const v = busy[day]?.[row] ?? 0;
              const share = v / top;
              return (
                <td
                  key={d}
                  className={`h-10 rounded tabular-nums ${share > 0.85 ? "text-black" : "text-cream"}`}
                  style={{ background: v ? `rgba(232, 80, 2, ${0.18 + share * 0.82})` : "rgba(249, 249, 249, 0.05)" }}
                >
                  {v}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
