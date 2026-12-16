import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  addRetailer,
  addReward,
  markCodesUsed,
  markShipment,
  removeLevelPrize,
  setCoinPrice,
  setLevelPrize,
  toggleReward,
  uploadCodes,
} from "./actions";

const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2 text-sm";
const card = "flex flex-col gap-3 rounded-lg border border-cream/10 p-4";

async function Rewards() {
  await requireStaff(["editor"]);
  const supabase = await createClient();
  const [{ data: retailers }, { data: rewards }, { data: stock }, { data: shipments }, { data: levelPrizes }, { data: usage }] =
    await Promise.all([
    supabase.from("retailers").select("id, name, website_url, active").order("name"),
    supabase
      .from("rewards")
      .select("id, title, kind, pro_only, active, expires_at, coin_price, retailers ( name )")
      .order("created_at", { ascending: false }),
    supabase.from("reward_stock").select("reward_id, remaining, given"),
    supabase
      .from("reward_shipments")
      .select(
        "id, status, full_name, address_line1, address_line2, town, postcode, created_at, shipped_at, rewards ( title )",
      )
      .in("status", ["needs_address", "address_given", "shipped"])
      .order("created_at", { ascending: true })
      .limit(200),
    supabase.from("level_rewards").select("level, reward_id, active, rewards ( title, retailers ( name ) )").order("level"),
    supabase.from("reward_code_report").select("reward_id, used_at"),
  ]);
  const usedBy = new Map<number, number>();
  for (const u of usage ?? []) if (u.used_at && u.reward_id != null) usedBy.set(u.reward_id, (usedBy.get(u.reward_id) ?? 0) + 1);
  const stockBy = new Map((stock ?? []).map((s) => [s.reward_id, s]));

  return (
    <>
      <p className="text-sm text-cream/60">
        Players earn these on the level road and by finishing sponsored quests. Discount codes are a Hunter Pro
        prize: a free player&apos;s code is held for 30 days in case they go Pro. Each player gets one single-use
        code per reward.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-cream/50">
            <tr>
              <th className="py-2 pr-4 font-medium">Reward</th>
              <th className="py-2 pr-4 font-medium">Retailer</th>
              <th className="py-2 pr-4 font-medium">Codes left</th>
              <th className="py-2 pr-4 font-medium">Given</th>
              <th className="py-2 pr-4 font-medium">Used</th>
              <th className="py-2 pr-4 font-medium">Coin price</th>
              <th className="py-2 pr-4 font-medium">Live</th>
            </tr>
          </thead>
          <tbody>
            {(rewards ?? []).map((r) => {
              const s = stockBy.get(r.id);
              const low = (s?.remaining ?? 0) < 20;
              return (
                <tr key={r.id} className="border-t border-cream/5">
                  <td className="py-2 pr-4">
                    {r.title}
                    {r.pro_only && <span className="ml-2 text-xs text-yellow-300">Pro</span>}
                    {r.kind === "physical" && <span className="ml-2 text-xs text-cream/60">Posted</span>}
                    {r.expires_at && (
                      <span className="ml-2 text-xs text-cream/40">
                        ends{" "}
                        {new Date(r.expires_at).toLocaleDateString("en-GB", { timeZone: "Europe/London" })}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-4 text-cream/70">{r.retailers?.name}</td>
                  <td className={`py-2 pr-4 ${low && r.kind !== "physical" ? "text-amber-300" : ""}`}>
                    {r.kind === "physical" ? "Posted" : (s?.remaining ?? 0)}
                  </td>
                  <td className="py-2 pr-4">{s?.given ?? 0}</td>
                  <td className="py-2 pr-4">{usedBy.get(r.id) ?? 0}</td>
                  <td className="py-2 pr-4">
                    <form action={setCoinPrice} className="flex gap-1">
                      <input type="hidden" name="id" value={r.id} />
                      <input
                        name="coin_price"
                        type="number"
                        min={1}
                        defaultValue={r.coin_price ?? ""}
                        placeholder="Not for sale"
                        aria-label={`Coin price for ${r.title}`}
                        className="w-28 rounded-md border border-cream/20 bg-cream/5 px-2 py-1 text-xs"
                      />
                      <button className="rounded-md border border-cream/20 px-2 text-xs">Set</button>
                    </form>
                  </td>
                  <td className="py-2 pr-4">
                    <form action={toggleReward}>
                      <input type="hidden" name="id" value={r.id} />
                      <button
                        name="active"
                        value={r.active ? "off" : "on"}
                        className={`rounded-full px-2 py-0.5 text-xs ${r.active ? "bg-brand-400 btn-chunky text-ink-950" : "border border-cream/20"}`}
                      >
                        {r.active ? "On" : "Off"}
                      </button>
                    </form>
                  </td>
                </tr>
              );
            })}
            {!rewards?.length && (
              <tr>
                <td colSpan={7} className="py-3 text-cream/50">
                  No rewards yet. Add a retailer, then a reward, then upload its codes.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Level road prizes</h2>
        <p className="text-sm text-cream/60">
          The prize a player gets for reaching a level (the plan: level 2, then every 5 levels). Only players who reach
          the level after it&apos;s set get it.
        </p>
        <div className="grid gap-4 lg:grid-cols-2">
          <table className="w-full text-left text-sm">
            <thead className="text-cream/50">
              <tr>
                <th className="py-2 pr-4 font-medium">Level</th>
                <th className="py-2 pr-4 font-medium">Prize</th>
                <th className="py-2 pr-4 font-medium" />
              </tr>
            </thead>
            <tbody>
              {(levelPrizes ?? []).map((lp) => (
                <tr key={lp.level} className="border-t border-cream/5">
                  <td className="py-2 pr-4">{lp.level}</td>
                  <td className="py-2 pr-4">
                    {lp.rewards?.retailers?.name}: {lp.rewards?.title}
                  </td>
                  <td className="py-2 pr-4">
                    <form action={removeLevelPrize}>
                      <input type="hidden" name="level" value={lp.level} />
                      <button className="rounded-md border border-cream/20 px-2 text-xs">Remove</button>
                    </form>
                  </td>
                </tr>
              ))}
              {!levelPrizes?.length && (
                <tr>
                  <td colSpan={3} className="py-3 text-cream/50">
                    No level prizes yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div className={card}>
            <h3 className="font-semibold">Set a level prize</h3>
            <ActionForm action={setLevelPrize} submit="Save prize">
              <input name="level" type="number" min={2} max={200} required placeholder="Level" aria-label="Level" className={input} />
              <select name="reward_id" required aria-label="Reward" className={`${input} bg-ink-900`}>
                <option value="">Pick a reward</option>
                {(rewards ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.retailers?.name}: {r.title}
                  </option>
                ))}
              </select>
            </ActionForm>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Codes used</h2>
        <p className="text-sm text-cream/60">
          Paste the codes from the retailer&apos;s monthly order report to mark them used. That moves them to Used in
          players&apos; wallets and gives you the numbers for the commission check.{" "}
          <a href="/admin/rewards/report" className="underline">
            Download every code given (CSV)
          </a>
        </p>
        <div className={card}>
          <ActionForm action={markCodesUsed} submit="Mark used" pendingLabel="Checking…">
            <select name="reward_id" required aria-label="Reward" className={`${input} bg-ink-900`}>
              <option value="">Pick a reward</option>
              {(rewards ?? []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.retailers?.name}: {r.title}
                </option>
              ))}
            </select>
            <textarea name="codes" rows={3} placeholder="One code per line" aria-label="Used codes" className={`${input} font-mono`} />
            <input name="file" type="file" accept=".csv,.txt,text/csv,text/plain" aria-label="Retailer report file" className="text-sm" />
          </ActionForm>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Posted rewards to send</h2>
        <p className="text-sm text-cream/60">
          Addresses are private: only staff and the player can see them. Mark each one sent once it&apos;s in the post.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-cream/50">
              <tr>
                <th className="py-2 pr-4 font-medium">Reward</th>
                <th className="py-2 pr-4 font-medium">Send to</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium" />
              </tr>
            </thead>
            <tbody>
              {(shipments ?? []).map((sh) => (
                <tr key={sh.id} className="border-t border-cream/5 align-top">
                  <td className="py-2 pr-4">{sh.rewards?.title}</td>
                  <td className="py-2 pr-4 whitespace-pre-line text-cream/80">
                    {sh.status === "needs_address"
                      ? "Waiting for the player's address"
                      : [sh.full_name, sh.address_line1, sh.address_line2, sh.town, sh.postcode].filter(Boolean).join("\n")}
                  </td>
                  <td className="py-2 pr-4">
                    {sh.status === "shipped"
                      ? `Sent ${sh.shipped_at ? new Date(sh.shipped_at).toLocaleDateString("en-GB", { timeZone: "Europe/London" }) : ""}`
                      : sh.status === "address_given"
                        ? "Ready to post"
                        : "No address yet"}
                  </td>
                  <td className="py-2 pr-4">
                    {sh.status === "address_given" && (
                      <form action={markShipment}>
                        <input type="hidden" name="id" value={sh.id} />
                        <button
                          name="status"
                          value="shipped"
                          className="rounded-full bg-brand-400 btn-chunky px-2 py-0.5 text-xs text-ink-950"
                        >
                          Mark sent
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
              {!shipments?.length && (
                <tr>
                  <td colSpan={4} className="py-3 text-cream/50">
                    Nothing to post yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className={card}>
          <h2 className="font-semibold">Upload codes</h2>
          <ActionForm action={uploadCodes} submit="Add codes" pendingLabel="Adding…">
            <select name="reward_id" required aria-label="Reward" className={`${input} bg-ink-900`}>
              <option value="">Pick a reward</option>
              {(rewards ?? []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.retailers?.name}: {r.title}
                </option>
              ))}
            </select>
            <textarea
              name="codes"
              rows={5}
              placeholder="One code per line"
              aria-label="Codes"
              className={`${input} font-mono`}
            />
            <input
              name="file"
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              aria-label="Codes file"
              className="text-sm"
            />
          </ActionForm>
        </section>

        <section className={card}>
          <h2 className="font-semibold">New reward</h2>
          <ActionForm action={addReward} submit="Add reward">
            <select name="retailer_id" required aria-label="Retailer" className={`${input} bg-ink-900`}>
              <option value="">Pick a retailer</option>
              {(retailers ?? []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <input
              name="title"
              required
              maxLength={80}
              placeholder="15% off at PDH Sports"
              aria-label="Title"
              className={input}
            />
            <textarea
              name="details"
              rows={2}
              placeholder="How to use it (optional)"
              aria-label="Details"
              className={input}
            />
            <textarea
              name="terms"
              rows={2}
              placeholder="Terms (optional)"
              aria-label="Terms"
              className={input}
            />
            <label className="flex flex-col gap-1 text-sm">
              Ends (optional)
              <input name="expires_at" type="date" className={input} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Coin price (optional: players can unlock it with coins)
              <input name="coin_price" type="number" min={1} placeholder="Not for sale" className={input} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Roughly worth, in £ (for &quot;Pro has saved you £X&quot;)
              <input name="value" inputMode="decimal" placeholder="6.00" className={input} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Each code lasts (days, optional)
              <input name="code_days" type="number" min={1} max={730} placeholder="90" className={input} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="pro_only" /> Hunter Pro only
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="physical" /> Posted item (like the metal coin): players give an address,
              no codes
            </label>
          </ActionForm>
        </section>

        <section className={card}>
          <h2 className="font-semibold">Retailers</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {(retailers ?? []).map((r) => (
              <li key={r.id}>
                {r.website_url ? (
                  <a href={r.website_url} target="_blank" rel="noopener" className="underline">
                    {r.name}
                  </a>
                ) : (
                  r.name
                )}
              </li>
            ))}
            {!retailers?.length && <li className="text-cream/50">None yet.</li>}
          </ul>
          <ActionForm action={addRetailer} submit="Add retailer">
            <input
              name="name"
              required
              placeholder="PDH Sports"
              aria-label="Retailer name"
              className={input}
            />
            <input
              name="website_url"
              placeholder="pdhsports.com"
              aria-label="Retailer website"
              className={input}
            />
          </ActionForm>
        </section>
      </div>
    </>
  );
}

export default function AdminRewardsPage() {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Rewards</h1>
      <Suspense fallback={<p className="text-cream/60">Loading rewards…</p>}>
        <Rewards />
      </Suspense>
    </section>
  );
}
