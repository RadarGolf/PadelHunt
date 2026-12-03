import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { HomeClubPicker } from "@/components/home-town-picker";
import { getUserId } from "@/lib/auth";
import { twilioConfig } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { saveProfile } from "../actions";
import { PhoneForm } from "../phone-form";

export const metadata = { title: "Settings", robots: { index: false } };

const card = "panel flex flex-col gap-3 p-5";

async function Settings() {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in?next=/me/settings");
  const supabase = await createClient();
  const [{ data: phone }, { data: profile }] = await Promise.all([
    supabase.from("phone_verifications").select("verified_at").eq("user_id", userId).maybeSingle(),
    supabase
      .from("profiles")
      .select("handle, display_name, is_public, areas ( name ), clubs ( id, name, town )")
      .eq("id", userId)
      .maybeSingle(),
  ]);
  const phoneChecksOn = twilioConfig() !== null;
  return (
    <>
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

      <section className={card} aria-labelledby="phone" id="phone">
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
    </>
  );
}

export default function SettingsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-10">
      <Link href="/me" className="text-sm text-cream/60 hover:text-cream">
        ← Profile
      </Link>
      <h1 className="text-4xl">Settings</h1>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <Settings />
      </Suspense>
      <form action="/auth/sign-out" method="post">
        <button className="rounded-full border border-cream/20 px-4 py-2 text-sm hover:border-cream/50">
          Sign out
        </button>
      </form>
    </main>
  );
}
