"use server";

import { z } from "zod";
import { refresh, updateTag } from "next/cache";
import { CLUBS_TAG } from "@/lib/data/clubs";
import { requireStaff } from "@/lib/auth";
import { inviteMessages, inviteUrl } from "@/lib/club-join";
import { publicEnv } from "@/lib/env";
import { friendlyError } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";


export type InviteState = {
  error?: string;
  url?: string;
  clubName?: string;
  email?: string;
  subject?: string;
  emailBody?: string;
  whatsapp?: string;
  flagship?: boolean;
};

const schema = z.object({
  club: z.string().trim().min(1, "Add the club's page address or slug"),
  email: z.email("Add the email address to send it to"),
  name: z.string().trim().max(80).optional(),
  flagship: z.literal("on").optional(),
});

/** "https://padelhunt.co.uk/clubs/northgate-padel?x" → "northgate-padel" */
function slugFrom(input: string): string {
  const path = input.replace(/^https?:\/\/[^/]+/i, "").split(/[?#]/)[0];
  const parts = path.split("/").filter(Boolean);
  const i = parts.findIndex((p) => p === "clubs" || p === "manage");
  return (i >= 0 ? parts[i + 1] : parts[parts.length - 1]) ?? "";
}

export async function createInvite(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const { roles } = await requireStaff(["editor"]);
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const { club, email, name } = parsed.data;
  const flagship = parsed.data.flagship === "on";
  if (flagship && !roles.includes("admin")) return { error: "Only admins can give the flagship offer." };
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("clubs")
    .select("id, name, slug")
    .eq("slug", slugFrom(club))
    .maybeSingle();
  if (!c) return { error: "No club with that address. Copy it from the club's page or Admin > Clubs." };
  const { data: token, error } = await supabase.rpc("create_club_invite", {
    target_club: c.id,
    invite_email: email,
    invite_name: name || undefined,
    invite_offer: flagship ? "flagship" : undefined,
  });
  if (error || !token) return { error: friendlyError(error, "We couldn't make the link. Please try again.") };
  const { data: wantsRaw } = await supabase.rpc("club_wants_summary", { club_slug: c.slug });
  const wants = (wantsRaw as { count?: number } | null)?.count ?? 0;
  const url = inviteUrl(publicEnv.NEXT_PUBLIC_SITE_URL, token);
  const m = inviteMessages({ clubName: c.name, contactName: name, wants, url, flagship });
  refresh();
  return { url, clubName: c.name, email, subject: m.subject, emailBody: m.email, whatsapp: m.whatsapp, flagship };
}

export async function revokeInvite(formData: FormData) {
  await requireStaff(["editor"]);
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_club_invite", { invite: id });
  if (error) throw new Error(error.message);
  refresh();
}

export async function setPlanByHand(formData: FormData) {
  await requireStaff(["editor"]);
  const slug = String(formData.get("slug") ?? "");
  const tier = String(formData.get("tier") ?? "");
  const active = formData.get("active") === "on";
  const supabase = await createClient();
  const { data: c } = await supabase.from("clubs").select("id").eq("slug", slug).maybeSingle();
  if (!c || (tier !== "basic" && tier !== "gold")) return;
  const { error } = await supabase.rpc("staff_set_club_plan", {
    target_club: c.id,
    plan_tier: tier,
    plan_billing: "year",
    make_active: active,
  });
  if (error) throw new Error(error.message);
  updateTag(CLUBS_TAG);
  refresh();
}
