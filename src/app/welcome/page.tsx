import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { HomeClubPicker, HomeTownPicker } from "@/components/home-town-picker";
import { getUserId, safeNext } from "@/lib/auth";
import { QUESTIONS, TRAVEL_CHOICES } from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/server";
import { saveWelcome, skipWelcome } from "./actions";

export const metadata = { title: "Welcome to PadelHunt", robots: { index: false } };

const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2";

async function Welcome({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  const next = safeNext(String((await searchParams).next ?? "/me"));
  const userId = await getUserId();
  if (!userId) redirect(`/sign-in?next=/welcome`);
  const supabase = await createClient();
  const [{ data: profile }, { data: prefs }] = await Promise.all([
    supabase
      .from("profiles")
      .select("handle, display_name, home_area_id, home_area_set_at, areas ( id, name, kind ), clubs ( id, name, town )")
      .eq("id", userId)
      .maybeSingle(),
    supabase.from("player_preferences").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  const home = profile?.areas
    ? { id: profile.areas.id, name: profile.areas.name, kind: profile.areas.kind, parent: null }
    : null;

  return (
    <>
      <ActionForm
        action={saveWelcome}
        submit={prefs?.answered_at ? "Save" : "Start hunting"}
        pendingLabel="Saving…"
        className="flex flex-col gap-6"
      >
        <input type="hidden" name="next" value={next} />
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 font-semibold">You</legend>
          <label className="flex flex-col gap-1 text-sm">
            Username {profile?.handle ? "" : "(needed)"}
            <input
              name="handle"
              required={!profile?.handle}
              pattern="@?[A-Za-z0-9_]{3,24}"
              defaultValue={profile?.handle ?? ""}
              placeholder="padel_hunter"
              className={input}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Name on your profile (optional)
            <input
              name="display_name"
              maxLength={60}
              defaultValue={profile?.display_name ?? ""}
              className={input}
            />
          </label>
          <div className="sm:col-span-2">
            <HomeTownPicker initial={home} />
            <p className="mt-1 text-xs text-cream/50">
              Used for local quests and your local leaderboard. You can change it once a month.
            </p>
          </div>
          <div className="sm:col-span-2">
            <HomeClubPicker
              initial={profile?.clubs ? { id: profile.clubs.id, name: profile.clubs.name, note: profile.clubs.town } : null}
            />
            <p className="mt-1 text-xs text-cream/50">Some quests are about your home club, like Home Sweet Home.</p>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 font-semibold">A few quick questions (all optional)</legend>
          {(Object.keys(QUESTIONS) as (keyof typeof QUESTIONS)[]).map((key) => (
            <div key={key} className="flex flex-col gap-2">
              <p className="text-sm">{QUESTIONS[key].label}</p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(QUESTIONS[key].options).map(([value, label]) => (
                  <label key={value} className="cursor-pointer">
                    <input
                      type="radio"
                      name={key}
                      value={value}
                      defaultChecked={prefs?.[key] === value}
                      className="peer sr-only"
                    />
                    <span className="block rounded-full border border-cream/15 px-3 py-1.5 text-sm peer-checked:border-brand-300 peer-checked:bg-brand-400 btn-chunky peer-checked:text-ink-950 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-300">
                      {label}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))}
          <label className="flex w-fit flex-col gap-1 text-sm">
            How far will you travel to play?
            <select
              name="travel_miles"
              defaultValue={prefs?.travel_miles ?? ""}
              className={`${input} bg-ink-900`}
            >
              <option value="">No preference</option>
              {TRAVEL_CHOICES.map((m) => (
                <option key={m} value={m}>
                  Up to {m} miles
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-cream/50">
            Your answers set your map&apos;s starting filters and help us bring the right clubs and rewards to
            PadelHunt. We only ever share totals, never your answers.
          </p>
        </fieldset>
      </ActionForm>
      {!prefs && (
        <ActionForm action={skipWelcome} submit="Skip for now" pendingLabel="…" className="flex flex-col">
          <input type="hidden" name="next" value={next === "/me" ? "/map" : next} />
        </ActionForm>
      )}
    </>
  );
}

export default function WelcomePage(props: PageProps<"/welcome">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10">
      <div>
        <h1 className="text-3xl font-black">Welcome to PadelHunt</h1>
        <p className="text-cream/60">Set up your hunter in under a minute.</p>
      </div>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <Welcome searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
