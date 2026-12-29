import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { openTest, setCity, setLeagues } from "./actions";
import { Switch, TestButton } from "./switch";

export const metadata = { title: "City Leagues" };

type Admin = {
  on: boolean;
  need: number;
  rules: Record<string, number>;
  cities: { area_id: number; name: string; crews: number; ready: number; open: boolean; leagues: { id: number; status: "open" | "on"; test: boolean; crews: number }[] }[];
};
const RULES = [
  ["league.crews", "Crews in a League"],
  ["league.players", "Players a Crew needs"],
  ["league.matches_each", "Matches against each Crew"],
  ["league.weeks", "Weeks to play every match"],
] as const;
const box = "flex flex-col rounded-lg border border-cream/10 p-5";
const crews = (n: number) => `${n} ${n === 1 ? "Crew" : "Crews"} with enough players`;

/** Everything about City Leagues: the main switch, each city's own, and the rules. */
export default async function LeaguesPage() {
  const { roles } = await requireStaff();
  const admin = roles.includes("admin");
  const { data, error } = await (await createClient()).rpc("league_admin");
  if (error) throw new Error(`Could not load the Leagues: ${error.message}`);
  const a = data as unknown as Admin;
  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <h1 className="text-2xl font-bold">City Leagues</h1>
      <section className={box}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold">{a.on ? "City Leagues are on" : "City Leagues are off"}</h2>
            <p className="text-sm text-cream/60">{a.on ? "Players see them in every city that’s switched on." : "Players don’t see them anywhere. Staff can still open a test League."}</p>
          </div>
          <Switch on={a.on} label="City Leagues" disabled={!admin} action={setLeagues} />
        </div>
      </section>
      <section className={box}>
        <h2 className="font-semibold">Cities</h2>
        <p className="mb-2 text-sm text-cream/60">Once Leagues are on, each city needs its own switch too.</p>
        {a.cities.map((c) => {
          const short = Math.max(0, a.need - c.ready);
          return (
            <div key={c.area_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-cream/10 py-3">
              <div className="min-w-40 flex-1">
                <p className="font-semibold">{c.name}</p>
                <p className="text-sm text-cream/60">
                  {[crews(c.ready), ...c.leagues.map((l) => `${l.test ? "test " : ""}League ${l.status === "on" ? "under way" : "open"} with ${l.crews} in`)].join(", ")}
                </p>
              </div>
              {admin && !c.leagues.some((l) => l.test) && <TestButton city={c.area_id} name={c.name} action={openTest} />}
              <span className="text-sm text-cream/60">{short ? `${short} short` : "Ready"}</span>
              <Switch on={c.open} label={c.name} city={c.area_id} disabled={!admin} action={setCity} />
            </div>
          );
        })}
        {!a.cities.length && <p className="border-t border-cream/10 pt-3 text-sm text-cream/60">No Crews in any city yet.</p>}
      </section>
      <section className={box}>
        <h2 className="mb-2 font-semibold">League rules</h2>
        <dl>
          {RULES.map(([k, label]) => (
            <div key={k} className="flex justify-between border-t border-cream/10 py-3 text-sm">
              <dt>{label}</dt>
              <dd className="font-semibold">{a.rules[k]}</dd>
            </div>
          ))}
        </dl>
        <Link href="/admin/settings" className="text-sm underline underline-offset-4">
          Change these in Settings
        </Link>
      </section>
    </div>
  );
}
