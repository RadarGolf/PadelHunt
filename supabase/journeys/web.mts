/**
 * Smoke test of the web pages clubs and staff use, after run.mts has filled the local database.
 * Needs the web app running against the local Supabase: next start -p 3100 (see README in this folder).
 */
import { createServerClient } from "@supabase/ssr";
import { API_URL, anon, check, makeStaff, note, results, section, sql, totpCode } from "./lib.mjs";

const BASE = process.env.WEB_URL ?? "http://localhost:3100";
const KEY = (anon() as unknown as { supabaseKey: string }).supabaseKey;

/** Signs in through @supabase/ssr so we get the same cookies the website sets. */
async function cookiesFor(email: string, password: string, mfa?: { factorId: string; code: () => string }) {
  const jar = new Map<string, string>();
  const db = createServerClient(API_URL, KEY, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach((x) => jar.set(x.name, x.value)) },
  });
  const s = await db.auth.signInWithPassword({ email, password });
  if (s.error) throw new Error(s.error.message);
  if (mfa) {
    const v = await db.auth.mfa.challengeAndVerify({ factorId: mfa.factorId, code: mfa.code() });
    if (v.error) throw new Error(v.error.message);
  }
  return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function page(path: string, cookie?: string) {
  const r = await fetch(BASE + path, { headers: cookie ? { cookie } : {}, redirect: "manual" });
  return { status: r.status, html: r.status === 200 ? await r.text() : "", location: r.headers.get("location") };
}
const text = (html: string) => html.replace(/<!--[\s\S]*?-->/g, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

section("Web: public and club pages");
const G = sql(`select slug from public.clubs where id = 3`);
const pub = await page(`/clubs/${G}`);
check("public club page renders", pub.status === 200, pub.status);
check("public club page shows the club's phone", text(pub.html).includes("0161 496 0000"));
check("public club page shows opening hours", /Monday\s*07:00 to 22:30/.test(text(pub.html)), text(pub.html).match(/Opening hours.{0,80}/)?.[0]);

const owner = await cookiesFor("owner@goldclub.journey.test", "journey-test-password");
const dash = await page(`/manage/${G}`, owner);
check("club dashboard renders for the owner", dash.status === 200, dash);
const t = text(dash.html);
check("dashboard shows the Club Crown card", t.includes("Club Crown"), t.slice(0, 300));
check("dashboard lists the Crown winner", t.includes("@ace_amy"));
check("dashboard shows the saved price and phone", dash.html.includes('value="24"') && dash.html.includes("0161 496 0000"));
check("dashboard shows the video guide", t.includes("Film it upright"));
note("dashboard shows report to-dos (none open after the club ticked it off)", t.includes("Players spotted something"));
const other = await page(`/manage/${sql(`select slug from public.clubs where id = 4`)}`, owner);
check("owner can't open another club's dashboard", other.status !== 200 || !text(other.html).includes("Club details"), other.status);
const anonDash = await page(`/manage/${G}`);
check("logged-out visitor is sent to sign in", anonDash.status !== 200 || !text(anonDash.html).includes("Club details"), anonDash);

section("Web: admin");
const adm = await makeStaff(`webadmin${Date.now()}@journey.test`, ["admin"]);
// A fresh 30-second window so the code isn't reused.
await new Promise((r) => setTimeout(r, 31_000));
const admin = await cookiesFor(adm.email, "journey-test-password", { factorId: adm.factorId!, code: () => totpCode(adm.totpSecret!) });
const ar = await page(`/admin/reviews?tab=clubs`, admin);
check("Admin > Reviews & reports > Club reports renders", ar.status === 200 && text(ar.html).includes("Club reports"), ar.status);
note("club reports queue text", text(ar.html).match(/Club reports \(\d+\)/)?.[0]);
const ar2 = await page(`/admin/reviews`, admin);
check("reviews queue still renders", ar2.status === 200 && text(ar2.html).includes("To check"), ar2.status);
const invites = await page(`/admin/invites`, admin);
check("Admin > Club invites renders", invites.status === 200, invites.status);
const playerAdmin = await page(`/admin/reviews`, owner);
check("club owner can't open admin", playerAdmin.status !== 200 || !text(playerAdmin.html).includes("To check"), playerAdmin.status);

const fails = results.filter((r) => r.kind === "check" && !r.ok);
console.log(`\n${fails.length} of ${results.filter((r) => r.kind === "check").length} web checks failed`);
process.exit(fails.length ? 1 : 0);
