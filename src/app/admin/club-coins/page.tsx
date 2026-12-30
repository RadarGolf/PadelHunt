import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { COIN_METALS, coinState, coinTips, coinUrl, type ClubCoins } from "@/lib/club-coins";
import { mediaUrl } from "@/lib/club-media";
import { createClient } from "@/lib/supabase/server";
import { Remake } from "./remake";

export const metadata = { title: "Club Coins" };

type Row = { club_id: number; path: string; clubs: { slug: string; name: string; club_coins: ClubCoins | null } };

/** Every club with a logo: its Coins, and which logos need a better file. */
export default async function ClubCoinsPage() {
  const { roles } = await requireStaff();
  const { data, error } = await (await createClient())
    .from("club_media")
    .select("club_id, path, clubs!inner ( slug, name, club_coins ( logo_path, folder, notes, design ) )")
    .eq("kind", "logo")
    .order("club_id", { ascending: false })
    .limit(1000);
  if (error) throw new Error(`Could not load the Coins: ${error.message}`);
  const rows = (data as unknown as Row[]).map((r) => {
    const coins = r.clubs.club_coins;
    const state = coinState(r.path, coins);
    const tips = state === "failed" ? ["Couldn’t be made. Try again, or ask the club for another file."] : state === "ready" ? coinTips(coins!.notes) : [];
    return { ...r, coins, state, tips };
  });
  const groups = [
    { title: "Needs a better logo", rows: rows.filter((r) => r.tips.length), empty: "None right now." },
    { title: "Being made", rows: rows.filter((r) => r.state === "making"), empty: "None waiting." },
    { title: "Ready", rows: rows.filter((r) => r.state === "ready" && !r.tips.length), empty: "None yet." },
  ];
  const editor = roles.some((r) => r === "admin" || r === "editor");
  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <div>
        <h1 className="text-2xl font-bold">Club Coins</h1>
        <p className="text-sm text-cream/70">
          Every logo a club uploads is made into its own Coins, usually within half an hour. Clubs without a logo show their initials.
        </p>
      </div>
      {groups.map((g) => (
        <section key={g.title} className="flex flex-col gap-3">
          <h2 className="font-semibold">
            {g.title} <span className="font-normal text-cream/50">{g.rows.length}</span>
          </h2>
          {g.rows.length === 0 ? (
            <p className="text-sm text-cream/60">{g.empty}</p>
          ) : (
            <ul className="flex flex-col">
              {g.rows.map((r) => (
                <li key={r.club_id} className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-cream/10 py-3">
                  <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-black">
                    {/* eslint-disable-next-line @next/next/no-img-element -- storage URL, already sized */}
                    <img src={mediaUrl(r.path)} alt="" className="max-h-full max-w-full object-contain p-1" />
                  </div>
                  <div className="min-w-48 flex-1">
                    <Link href={`/manage/${r.clubs.slug}`} className="font-semibold hover:underline">{r.clubs.name}</Link>
                    {r.tips.map((t) => (
                      <p key={t} className="text-sm text-amber-300">{t}</p>
                    ))}
                  </div>
                  {r.coins?.folder && (
                    <div className="flex">
                      {COIN_METALS.map((m) => (
                        // eslint-disable-next-line @next/next/no-img-element -- storage URL, already sized
                        <img key={m} src={coinUrl(r.coins!.folder!, m)} alt={`${m} Coin`} width={72} height={72} loading="lazy" />
                      ))}
                    </div>
                  )}
                  {editor && r.state !== "making" && <Remake club={r.club_id} name={r.clubs.name} />}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
