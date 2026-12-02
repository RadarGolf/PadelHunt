import { pdfSafe } from "@/lib/club-forms";
import { requireClubAccess } from "@/lib/manage";
import { scanUrl } from "@/lib/scan-url";
import { buildStandPdf } from "@/lib/stand-pdf";

export async function GET(_req: Request, ctx: RouteContext<"/manage/[slug]/stand">) {
  const { slug } = await ctx.params;
  const { supabase, club } = await requireClubAccess(slug);
  const { data: code } = await supabase.from("club_scan_codes").select("code").eq("club_id", club.id).maybeSingle();
  if (club.partner_status !== "active" || !code) {
    return new Response("This club isn't a partner yet.", { status: 404 });
  }
  const bytes = await buildStandPdf(club.name, scanUrl(club.slug, code.code));
  const file = pdfSafe(club.name).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "club";
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="padelhunt-stand-${file}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
