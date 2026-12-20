import "server-only";
import { DEFAULT_PRICES, isInviteToken, type PlanPrices } from "@/lib/club-join";
import { createClient } from "@/lib/supabase/server";

export type Invite = {
  club: { id: number; slug: string; name: string; town: string | null; live: boolean; tier: "inactive" | "basic" | "gold" };
  email: string;
  contact_name: string | null;
  wants: number;
  state: "open" | "claimed" | "expired" | "revoked";
  member: boolean;
  founding_open: boolean;
  /** Only true on a Founding Flagship link (Gold free for year one). Only the link holder sees it. */
  flagship: boolean;
};

/** The club and details behind an invite link, or null for a link we never made. */
export async function getInvite(token: string): Promise<Invite | null> {
  if (!isInviteToken(token)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("invite_preview", { token });
  return (data as Invite | null) ?? null;
}

type Db = Awaited<ReturnType<typeof createClient>>;

/** Plan prices from Admin > Settings (falls back to £25 / £50 a month). */
export async function getPlanPrices(supabase: Db): Promise<PlanPrices> {
  const { data } = await supabase
    .from("settings")
    .select("key, value")
    .in("key", ["plans.basic.month_pence", "plans.gold.month_pence"]);
  const get = (k: string, d: number) => {
    const v = Number(data?.find((r) => r.key === k)?.value);
    return Number.isFinite(v) && v > 0 ? v : d;
  };
  return {
    basicMonthPence: get("plans.basic.month_pence", DEFAULT_PRICES.basicMonthPence),
    goldMonthPence: get("plans.gold.month_pence", DEFAULT_PRICES.goldMonthPence),
  };
}
