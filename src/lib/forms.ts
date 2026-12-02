/** Shared shape for server action results shown next to a form. */
export type FormState = { ok?: boolean; message?: string; error?: string };

/** Turns a Supabase/Postgres error into a sentence a person can act on. */
export function friendlyError(e: { message?: string; code?: string } | null | undefined, fallback: string): string {
  if (!e) return fallback;
  if (e.code === "42501") return "You don't have permission to do that.";
  if (e.code === "23505") return "That already exists.";
  if (e.code === "P0001" || e.code === "P0002" || e.code === "28000") return e.message ?? fallback;
  return fallback;
}
