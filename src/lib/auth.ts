import "server-only";
import { redirect, notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

export type StaffRole = Database["public"]["Enums"]["staff_role"];

/** Returns the verified signed-in user id, or null. */
export async function getUserId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub ?? null;
}

export async function getStaffRoles(userId: string): Promise<StaffRole[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("staff_roles").select("role").eq("user_id", userId);
  return (data ?? []).map((r) => r.role);
}

/** True once this session has passed two-step sign-in (an authenticator app code). */
export async function hasTwoStepSession(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.aal === "aal2";
}

/**
 * Staff powers need two-step sign-in; the database enforces the same rule (has_staff_role()).
 * Sends staff without it to set it up or enter a code.
 */
export async function requireTwoStep(next: string) {
  if (!(await hasTwoStepSession())) redirect(`/account/two-step?next=${encodeURIComponent(safeNext(next))}`);
}

/** Use at the top of every admin page and admin server action. */
export async function requireStaff(allowed?: StaffRole[]) {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in?next=/admin");
  const roles = await getStaffRoles(userId);
  const ok = roles.includes("admin") || (allowed ? roles.some((r) => allowed.includes(r)) : roles.length > 0);
  // Hide the admin area entirely from anyone who is not staff.
  if (!ok) notFound();
  await requireTwoStep("/admin");
  return { userId, roles };
}

/** Only allow relative in-site redirects after sign in. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/";
  return next;
}
