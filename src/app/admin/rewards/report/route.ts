import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Quote everything, and stop spreadsheet formulas sneaking in through a code.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** Every code handed out, for the retailer's monthly commission check. No player details. */
export async function GET() {
  await requireStaff(["editor"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reward_code_report")
    .select("retailer, reward, code, assigned_at, used_at, used_by, expires_at")
    .order("assigned_at", { ascending: false })
    .limit(50000);
  if (error) return new Response(error.message, { status: 500 });
  const head = ["Retailer", "Reward", "Code", "Given", "Used", "Marked used by", "Expires"];
  const rows = (data ?? []).map((r) =>
    [r.retailer, r.reward, r.code, r.assigned_at, r.used_at, r.used_by, r.expires_at].map(cell).join(","),
  );
  const day = new Date().toISOString().slice(0, 10);
  return new Response([head.map(cell).join(","), ...rows].join("\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="padelhunt-codes-${day}.csv"`,
      "cache-control": "no-store",
    },
  });
}
