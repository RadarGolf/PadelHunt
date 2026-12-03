import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUserId } from "@/lib/auth";
import { ActionForm } from "@/components/action-form";
import { HomeClubPicker } from "@/components/home-town-picker";
import { BadgePin, QuestCard } from "@/components/game";
import { getMyQuests } from "@/lib/data/quests";
import { twilioConfig } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { levelProgress } from "@/lib/levels";
import { buyReward, retryRewards, saveProfile } from "./actions";
import { PhoneForm } from "./phone-form";

export const metadata = { title: "Your PadelHunt", robots: { index: false } };

const TIER_LABEL: Record<string, string> = { bronze: "Bronze", silver: "Silver", gold: "Gold" };
const TIER_TEXT: Record<string, string> = {
  bronze: "text-orange-300",
  silver: "text-slate-200",
  gold: "text-yellow-300",
};

const card = "flex flex-col gap-3 rounded-lg border border-cream/10 p-5";

async function Me() {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in?next=/me");
  const supabase = await createClient();
  const [
    { data: collection },
    { data: rewards },
    { data: phone },
    { count: managed },
    quests,
    { data: badges },
    { data: profile },
    { data: progress },
    { data: level2 },
    { data: shop },
  ] = await Promise.all([
    supabase
      .from("my_collection")
      .select("slug, name, town, first_scanned_at, visits, tier")
      .order("first_scanned_at", { ascending: false }),
    supabase
      .from("my_rewards")
      .select("code, title, details, terms, expires_at, retailer, website_url")
      .order("assigned_at", { ascending: false }),
    supabase.from("phone_verifications").select("verified_at").eq("user_id", userId).maybeSingle(),
    supabase.from("club_members").select("club_id", { count: "exact", head: true }).eq("user_id", userId),
    getMyQuests(),
    supabase
      .from("user_badges")
      .select("earned_at, badges ( slug, name, tier )")
      .eq("user_id", userId)
      .order("earned_at"),
    supabase
      .from("profiles")
      .select("handle, display_name, is_public, areas ( name ), clubs ( id, name, town )")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("my_progress")
      .select("xp, level, coins, level_xp, level_title, next_level, next_level_xp, next_level_coins")
      .maybeSingle(),
    // Players who haven't earned anything yet have no progress row, so show level 2 as the next step.
    supabase.from("levels").select("level, xp_required, coins").eq("level", 2).maybeSingle(),
    supabase
      .from("rewards")
      .select("id, title, details, coin_price, retailers ( name )")
      .not("coin_price", "is", null)
      .eq("active", true)
      .order("coin_price"),
  ]);
  const owned = new Set((rewards ?? []).map((r) => r.title));
  const xp = progress?.xp ?? 0;
  const level = progress?.level ?? 1;
  const coins = progress?.coins ?? 0;
  const next = progress
    ? { level: progress.next_level, xp: progress.next_level_xp, coins: progress.next_level_coins }
    : { level: level2?.level ?? null, xp: level2?.xp_required ?? null, coins: level2?.coins ?? null };
  const bar = levelProgress(xp, progress?.level_xp ?? 0, next.xp);
  const inProgress = quests.filter((q) => !q.completed_at && (q.progress ?? 0) > 0);
  const upNext = (inProgress.length ? inProgress : quests.filter((q) => !q.completed_at)).slice(0, 4);
  const waiting = quests.filter(
    (q) => q.completed_at && (q.reward_result === "needs_phone" || q.reward_result === "out_of_codes"),
  );
  const phoneChecksOn = twilioConfig() !== null;

  return (
    <>
      <section className={`${card} border-brand-400/30`} aria-labelledby="level">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-cream/50">Your level</p>
            <h2 id="level" className="text-4xl font-black">
              {level}
              {progress?.level_title && (
                <span className="ml-2 text-lg font-semibold text-cream/70">{progress.level_title}</span>
              )}
            </h2>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wide text-cream/50">Coins</p>
            <p className="text-3xl font-black text-orange-400">{coins.toLocaleString("en-GB")}</p>
          </div>
        </div>
        <div>
          <div
            className="h-3 rounded-full bg-cream/10"
            role="progressbar"
            aria-label="XP to next level"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(bar * 100)}
          >
            <div className="h-3 rounded-full bg-brand-400 btn-chunky" style={{ width: `${Math.round(bar * 100)}%` }} />
          </div>
          <p className="mt-1 text-xs text-cream/60">
            {xp.toLocaleString("en-GB")} XP
            {next.xp != null
              ? ` · ${(next.xp - xp).toLocaleString("en-GB")} XP to level ${next.level}${next.coins ? ` (+${next.coins} coins)` : ""}`
              : " · top level!"}
          </p>
        </div>
        <p className="text-xs text-cream/50">
          Earn XP by collecting new clubs, visiting again and finishing quests.
        </p>
        {profile?.areas?.name ? (
          <p className="text-sm text-cream/70">
            Home: <strong>{profile.areas.name}</strong> ·{" "}
            <Link href="/welcome" className="text-brand-300 underline">
              change
            </Link>
          </p>
        ) : (
          <Link href="/welcome" className="text-sm text-brand-300 underline">
            Set your home town for local quests and leaderboards
          </Link>
        )}
      </section>

      <section className={card} aria-labelledby="collection">
        <div className="flex items-baseline justify-between">
          <h2 id="collection" className="text-xl font-bold">
            Your collection
          </h2>
          <span className="text-3xl font-black text-brand-300">{collection?.length ?? 0}</span>
        </div>
        {collection?.length ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {collection.map((c) => (
              <li key={c.slug} className="rounded-md bg-cream/5 p-3">
                <Link href={`/clubs/${c.slug}`} className="font-semibold hover:underline">
                  {c.name}
                </Link>
                <p className="text-xs text-cream/50">
                  {c.tier && <span className={TIER_TEXT[c.tier]}>{TIER_LABEL[c.tier]} · </span>}
                  {c.town ? `${c.town} · ` : ""}first collected{" "}
                  {new Date(c.first_scanned_at!).toLocaleDateString("en-GB", { timeZone: "Europe/London" })}
                  {c.visits! > 1 && ` · ${c.visits} visits`}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-cream/60">
            Nothing yet. Find a partner club on the{" "}
            <Link href="/map" className="text-brand-300 underline">
              map
            </Link>{" "}
            and scan the QR stand at reception.
          </p>
        )}
      </section>

      <section className={card} aria-labelledby="quests">
        <div className="flex items-baseline justify-between">
          <h2 id="quests" className="text-xl font-bold">
            Your quests
          </h2>
          <Link href="/quests" className="text-sm text-brand-300 underline">
            All quests
          </Link>
        </div>
        {upNext.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {upNext.map((q) => (
              <QuestCard key={q.slug} q={q} />
            ))}
          </div>
        ) : (
          <p className="text-cream/60">You&apos;ve finished every live quest. New hunts drop each month.</p>
        )}
      </section>

      <section className={card} aria-labelledby="badges">
        <h2 id="badges" className="text-xl font-bold">
          Badge cabinet
        </h2>
        {badges?.length ? (
          <div className="flex flex-wrap gap-3">
            {badges.map((b) =>
              b.badges ? <BadgePin key={b.badges.slug} name={b.badges.name} tier={b.badges.tier} /> : null,
            )}
          </div>
        ) : (
          <p className="text-cream/60">
            Finish quests to earn badges. Your first one comes with your first club.
          </p>
        )}
      </section>

      <section className={card} aria-labelledby="rewards">
        <h2 id="rewards" className="text-xl font-bold">
          Your rewards
        </h2>
        {rewards?.length ? (
          <ul className="flex flex-col gap-3">
            {rewards.map((r) => (
              <li key={r.code} className="rounded-md bg-cream/5 p-3">
                <p className="font-semibold">{r.title}</p>
                <p className="text-sm text-cream/60">{r.retailer}</p>
                <p className="mt-2 select-all font-mono text-lg font-bold tracking-wider text-brand-300">
                  {r.code}
                </p>
                {r.details && <p className="mt-1 text-sm text-cream/70">{r.details}</p>}
                {r.expires_at && (
                  <p className="text-xs text-cream/50">
                    Use by {new Date(r.expires_at).toLocaleDateString("en-GB", { timeZone: "Europe/London" })}
                  </p>
                )}
                {r.terms && (
                  <details className="text-xs text-cream/50">
                    <summary className="cursor-pointer">Terms</summary>
                    <p className="whitespace-pre-line">{r.terms}</p>
                  </details>
                )}
                {r.website_url && (
                  <a
                    href={r.website_url}
                    target="_blank"
                    rel="noopener"
                    className="text-sm text-brand-300 underline"
                  >
                    Shop at {r.retailer}
                  </a>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-cream/60">Finish hunts to unlock discount codes from our partner shops.</p>
        )}
        {waiting.length > 0 && phone && (
          <ActionForm action={retryRewards} submit="Check for my rewards" pendingLabel="Checking…">
            <p className="text-sm text-amber-300">
              {waiting.length} reward{waiting.length === 1 ? " is" : "s are"} waiting for new codes from the
              shop.
            </p>
          </ActionForm>
        )}
      </section>

      {!!shop?.length && (
        <section className={card} aria-labelledby="shop">
          <h2 id="shop" className="text-xl font-bold">
            Spend your coins
          </h2>
          <p className="text-sm text-cream/60">
            Unlock discount codes from partner shops. Character outfits are coming later.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {shop.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 rounded-md bg-cream/5 p-3">
                <p className="font-semibold">{r.title}</p>
                <p className="text-sm text-cream/60">{r.retailers?.name}</p>
                {r.details && <p className="text-xs text-cream/60">{r.details}</p>}
                {owned.has(r.title) ? (
                  <p className="text-sm text-brand-300">✓ Unlocked: see Your rewards</p>
                ) : (
                  <ActionForm
                    action={buyReward}
                    submit={`Unlock for ${r.coin_price} coins`}
                    pendingLabel="Unlocking…"
                  >
                    <input type="hidden" name="reward" value={r.id} />
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={card} aria-labelledby="phone">
        <h2 id="phone" className="text-xl font-bold">
          Phone check
        </h2>
        {phone ? (
          <p className="text-brand-300">✓ Your number is checked. Rewards are unlocked.</p>
        ) : phoneChecksOn ? (
          <>
            <p className="text-sm text-cream/70">
              Check your mobile once to unlock rewards. One number per account keeps rewards fair.
            </p>
            <PhoneForm />
          </>
        ) : (
          <p className="text-sm text-cream/60">
            Phone checks open at launch. You&apos;ll need one before you can unlock rewards.
          </p>
        )}
      </section>

      <section className={card} aria-labelledby="profile">
        <h2 id="profile" className="text-xl font-bold">
          Your profile
        </h2>
        {profile?.handle && profile.is_public && (
          <Link href={`/u/${profile.handle}`} className="text-sm text-brand-300 underline">
            padelhunt.co.uk/u/{profile.handle}
          </Link>
        )}
        <ActionForm action={saveProfile} submit="Save profile">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              Username
              <input
                name="handle"
                required
                pattern="@?[A-Za-z0-9_]{3,24}"
                defaultValue={profile?.handle ?? ""}
                placeholder="padel_hunter"
                className="rounded-md border border-cream/20 bg-cream/5 px-3 py-2"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Name shown on your profile
              <input
                name="display_name"
                maxLength={60}
                defaultValue={profile?.display_name ?? ""}
                className="rounded-md border border-cream/20 bg-cream/5 px-3 py-2"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="is_public" defaultChecked={profile?.is_public ?? true} /> Show my
            badges and club count publicly
          </label>
          <HomeClubPicker
            initial={
              profile?.clubs
                ? { id: profile.clubs.id, name: profile.clubs.name, note: profile.clubs.town ?? undefined }
                : null
            }
          />
        </ActionForm>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/welcome" className="text-sm text-cream/60 underline">
            Edit your home town and sign-up answers
          </Link>
          <Link href="/account/password" className="text-sm text-cream/60 underline">
            Set or change your password
          </Link>
          <Link href="/friends" className="text-sm text-cream/60 underline">
            Friends and invite link
          </Link>
        </div>
      </section>

      {!!managed && (
        <Link href="/manage" className="text-brand-300 underline">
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
          <button className="text-sm text-cream/60 hover:text-cream">Sign out</button>
        </form>
      </div>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <Me />
      </Suspense>
    </main>
  );
}
