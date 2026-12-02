import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUserId } from "@/lib/auth";
import { twilioConfig } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { PhoneForm } from "./phone-form";

export const metadata = { title: "Your PadelHunt", robots: { index: false } };

const card = "flex flex-col gap-3 rounded-lg border border-white/10 p-5";

async function Me() {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in?next=/me");
  const supabase = await createClient();
  const [{ data: collection }, { data: rewards }, { data: phone }, { count: managed }] = await Promise.all([
    supabase.from("my_collection").select("slug, name, town, first_scanned_at, visits").order("first_scanned_at", { ascending: false }),
    supabase.from("my_rewards").select("code, title, details, terms, expires_at, retailer, website_url").order("assigned_at", { ascending: false }),
    supabase.from("phone_verifications").select("verified_at").eq("user_id", userId).maybeSingle(),
    supabase.from("club_members").select("club_id", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  const phoneChecksOn = twilioConfig() !== null;

  return (
    <>
      <section className={card} aria-labelledby="collection">
        <div className="flex items-baseline justify-between">
          <h2 id="collection" className="text-xl font-bold">Your collection</h2>
          <span className="text-3xl font-black text-lime-300">{collection?.length ?? 0}</span>
        </div>
        {collection?.length ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {collection.map((c) => (
              <li key={c.slug} className="rounded-md bg-white/5 p-3">
                <Link href={`/clubs/${c.slug}`} className="font-semibold hover:underline">
                  {c.name}
                </Link>
                <p className="text-xs text-white/50">
                  {c.town ? `${c.town} · ` : ""}first collected{" "}
                  {new Date(c.first_scanned_at!).toLocaleDateString("en-GB", { timeZone: "Europe/London" })}
                  {c.visits! > 1 && ` · ${c.visits} visits`}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-white/60">
            Nothing yet. Find a partner club on the <Link href="/map" className="text-lime-300 underline">map</Link> and scan
            the QR stand at reception.
          </p>
        )}
      </section>

      <section className={card} aria-labelledby="rewards">
        <h2 id="rewards" className="text-xl font-bold">Your rewards</h2>
        {rewards?.length ? (
          <ul className="flex flex-col gap-3">
            {rewards.map((r) => (
              <li key={r.code} className="rounded-md bg-white/5 p-3">
                <p className="font-semibold">{r.title}</p>
                <p className="text-sm text-white/60">{r.retailer}</p>
                <p className="mt-2 select-all font-mono text-lg font-bold tracking-wider text-lime-300">{r.code}</p>
                {r.details && <p className="mt-1 text-sm text-white/70">{r.details}</p>}
                {r.expires_at && (
                  <p className="text-xs text-white/50">
                    Use by {new Date(r.expires_at).toLocaleDateString("en-GB", { timeZone: "Europe/London" })}
                  </p>
                )}
                {r.terms && (
                  <details className="text-xs text-white/50">
                    <summary className="cursor-pointer">Terms</summary>
                    <p className="whitespace-pre-line">{r.terms}</p>
                  </details>
                )}
                {r.website_url && (
                  <a href={r.website_url} target="_blank" rel="noopener" className="text-sm text-lime-300 underline">
                    Shop at {r.retailer}
                  </a>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-white/60">Finish hunts to unlock discount codes from our partner shops.</p>
        )}
      </section>

      <section className={card} aria-labelledby="phone">
        <h2 id="phone" className="text-xl font-bold">Phone check</h2>
        {phone ? (
          <p className="text-lime-300">✓ Your number is checked. Rewards are unlocked.</p>
        ) : phoneChecksOn ? (
          <>
            <p className="text-sm text-white/70">Check your mobile once to unlock rewards. One number per account keeps rewards fair.</p>
            <PhoneForm />
          </>
        ) : (
          <p className="text-sm text-white/60">Phone checks open at launch. You&apos;ll need one before you can unlock rewards.</p>
        )}
      </section>

      {!!managed && (
        <Link href="/manage" className="text-lime-300 underline">
          Manage your club
        </Link>
      )}
    </>
  );
}

export default function MePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black">Your PadelHunt</h1>
        <form action="/auth/sign-out" method="post">
          <button className="text-sm text-white/60 hover:text-white">Sign out</button>
        </form>
      </div>
      <Suspense fallback={<p className="text-white/60">Loading…</p>}>
        <Me />
      </Suspense>
    </main>
  );
}
