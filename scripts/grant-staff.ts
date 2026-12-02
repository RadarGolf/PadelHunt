/**
 * Gives a signed-up user a PadelHunt staff role (admin, editor or moderator).
 * Run: npx tsx scripts/grant-staff.ts someone@example.com admin
 * Env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY. The person must have signed in once.
 */
import { createClient } from "@supabase/supabase-js";

const [email, role = "admin"] = process.argv.slice(2);
if (!email || !["admin", "editor", "moderator"].includes(role)) {
  console.error("Usage: grant-staff.ts <email> [admin|editor|moderator]");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY");
const db = createClient(new URL(url).origin, secret, { auth: { persistSession: false } });

async function main() {
  for (let page = 1; page < 100; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (user) {
      const { error: e } = await db.from("staff_roles").upsert({ user_id: user.id, role }, { onConflict: "user_id,role", ignoreDuplicates: true });
      if (e) throw e;
      console.log(`Done: that account is now ${role}.`);
      return;
    }
    if (data.users.length < 1000) break;
  }
  console.error("No account with that email yet. Sign in on the site once, then run this again.");
  process.exit(1);
}
main();
