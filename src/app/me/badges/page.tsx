import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import type { Tier } from "@/components/game";
import { getUserId } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ShowcasePicker } from "./picker";

export const metadata = { title: "Your badges", robots: { index: false } };

async function Badges() {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in?next=/me/badges");
  const supabase = await createClient();
  const [{ data: earned }, { data: picks }] = await Promise.all([
    supabase
      .from("user_badges")
      .select("earned_at, tier, badges ( id, name, tier )")
      .eq("user_id", userId)
      .order("earned_at", { ascending: false }),
    supabase.from("profile_showcase").select("badge_id, slot").eq("user_id", userId).order("slot"),
  ]);
  const badges = (earned ?? []).flatMap((b) =>
    b.badges ? [{ id: b.badges.id, name: b.badges.name, tier: (b.tier ?? b.badges.tier) as Tier }] : [],
  );
  if (!badges.length)
    return (
      <p className="panel p-5 text-cream/70">
        Finish quests to earn badges. Your first one comes with your first club.{" "}
        <Link href="/quests" className="text-brand-300 underline">
          See the quests
        </Link>
      </p>
    );
  return (
    <section className="panel flex flex-col gap-4 p-5">
      <h2 className="text-xl">Showcase</h2>
      <p className="text-sm text-cream/70">
        Pick up to 6 badges to show on your profile. Until you pick, we show your best and newest.
      </p>
      <ShowcasePicker badges={badges} picked={(picks ?? []).map((p) => p.badge_id)} />
    </section>
  );
}

export default function BadgesPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-4 py-10">
      <Link href="/me" className="text-sm text-cream/60 hover:text-cream">
        ← Profile
      </Link>
      <h1 className="text-4xl">Badges</h1>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <Badges />
      </Suspense>
    </main>
  );
}
