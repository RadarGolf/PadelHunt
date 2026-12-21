/**
 * Helpers for the end-to-end journey tests. They run against the LOCAL Supabase only
 * (`npx supabase start`), signing in as real test users and calling the same tables and
 * functions the app and the club dashboard call, so row level security applies as in production.
 */
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function localEnv() {
  const out = execFileSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const env: Record<string, string> = {};
  for (const line of out.split("\n")) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m) env[m[1]!] = m[2]!;
  }
  return env;
}

const env = localEnv();
export const API_URL = env.API_URL!;
const ANON = env.ANON_KEY!;
const SERVICE = env.SERVICE_ROLE_KEY!;
export const DB_URL = env.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if (!/127\.0\.0\.1|localhost/.test(API_URL) || !/127\.0\.0\.1|localhost/.test(DB_URL)) {
  throw new Error("Journey tests only run against the local Supabase.");
}

export const service = createClient(API_URL, SERVICE, { auth: { persistSession: false } });
export const anon = () => createClient(API_URL, ANON, { auth: { persistSession: false } });

/** Runs SQL as the database owner (test set-up and "time travel" only, never app behaviour). */
export function sql(query: string): string {
  return execFileSync("psql", [DB_URL, "-v", "ON_ERROR_STOP=1", "-Atqc", query], { encoding: "utf8" }).trim();
}
export const sqlJson = <T,>(query: string): T => JSON.parse(sql(`select coalesce(json_agg(t), '[]') from (${query}) t`)) as T;

/* ---------- results ---------- */

type Row = { area: string; name: string; ok: boolean; detail?: string; kind: "check" | "note" };
export const results: Row[] = [];
let area = "";
export const section = (name: string) => {
  area = name;
  console.log(`\n## ${name}`);
};
export function check(name: string, ok: boolean, detail?: unknown) {
  const d = detail === undefined ? undefined : typeof detail === "string" ? detail : JSON.stringify(detail);
  results.push({ area, name, ok, detail: d, kind: "check" });
  console.log(`${ok ? "  ok  " : "  FAIL"} ${name}${!ok && d ? `  →  ${d.slice(0, 400)}` : ""}`);
}
export function note(name: string, detail?: unknown) {
  const d = detail === undefined ? undefined : typeof detail === "string" ? detail : JSON.stringify(detail);
  results.push({ area, name, ok: true, detail: d, kind: "note" });
  console.log(`  note ${name}${d ? `  →  ${d.slice(0, 400)}` : ""}`);
}
/** Runs a step; a thrown error is recorded as a failure and the journey carries on. */
export async function step<T>(name: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (e) {
    check(name, false, e instanceof Error ? e.message : e);
    return null;
  }
}
/** Unwraps a Supabase response, throwing its error. */
export function must<T>(r: { data: T; error: { message: string; code?: string } | null }, what = "call"): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}${r.error.code ? ` (${r.error.code})` : ""}`);
  return r.data;
}

/* ---------- users ---------- */

export type User = { id: string; email: string; db: SupabaseClient; handle?: string; factorId?: string; totpSecret?: string };
const PASSWORD = "journey-test-password";

export async function makeUser(email: string, opts: { daysOld?: number } = {}): Promise<User> {
  const created = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (created.error) throw new Error(`create ${email}: ${created.error.message}`);
  const id = created.data.user!.id;
  if (opts.daysOld) {
    sql(`update auth.users set created_at = now() - interval '${opts.daysOld} days' where id = '${id}'`);
    sql(`update public.profiles set created_at = now() - interval '${opts.daysOld} days' where id = '${id}'`);
  }
  const db = anon();
  const s = await db.auth.signInWithPassword({ email, password: PASSWORD });
  if (s.error) throw new Error(`sign in ${email}: ${s.error.message}`);
  return { id, email, db };
}

/** Base32 (RFC 4648) to bytes, for the authenticator secret. */
function base32(s: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of s.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const out: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
export function totpCode(secret: string, at = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac("sha1", base32(secret)).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  const n = ((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).toString();
  return n.padStart(6, "0");
}

/** A staff member signed in with two-step (aal2), as staff must be. */
export async function makeStaff(email: string, roles: string[]): Promise<User> {
  const u = await makeUser(email, { daysOld: 30 });
  for (const role of roles) sql(`insert into public.staff_roles (user_id, role) values ('${u.id}', '${role}') on conflict do nothing`);
  const enrolled = must(await u.db.auth.mfa.enroll({ factorType: "totp" }), "mfa enroll");
  const secret = (enrolled as { totp: { secret: string } }).totp.secret;
  must(await u.db.auth.mfa.challengeAndVerify({ factorId: (enrolled as { id: string }).id, code: totpCode(secret) }), "mfa verify");
  return { ...u, factorId: (enrolled as { id: string }).id, totpSecret: secret };
}

export const ukToday = () => sql(`select (now() at time zone 'Europe/London')::date`);
