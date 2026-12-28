import { avatarUri } from "./character";
import { supabase } from "./supabase";

/** Players you've blocked. The server stops them reaching you; this keeps them off the lists you see. */
export type Blocked = { handle: string; name: string | null; head: string | null };

export async function getBlocked(): Promise<Blocked[]> {
  const { data, error } = await supabase.rpc("my_blocks");
  if (error) throw new Error("Couldn't load this. Check your signal and try again.");
  return (data as unknown as { handle: string; name: string | null; head_path: string | null }[]).map((p) => ({ handle: p.handle, name: p.name, head: p.head_path ? avatarUri(p.head_path) : null }));
}

let hidden: Promise<Set<string>> | null = null;
const forget = () => {
  hidden = null;
};
supabase.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_IN" || event === "SIGNED_OUT") forget();
});

/** Who to leave out of lists. Nobody when signed out, or when it can't be loaded. */
function hiddenHandles(): Promise<Set<string>> {
  hidden ??= getBlocked()
    .then((all) => new Set(all.map((p) => p.handle)))
    .catch(() => {
      forget();
      return new Set<string>();
    });
  return hidden;
}

export async function withoutBlocked<T>(rows: T[], handleOf: (row: T) => string | null | undefined): Promise<T[]> {
  const out = await hiddenHandles();
  return out.size ? rows.filter((r) => !out.has(handleOf(r) ?? "")) : rows;
}

/** On a race the place still counts, so the row stays and the name goes. */
export async function maskBlocked<T extends { handle: string; name?: string | null }>(rows: T[]): Promise<T[]> {
  const out = await hiddenHandles();
  return out.size ? rows.map((r) => (out.has(r.handle) ? { ...r, handle: "Hidden", name: null } : r)) : rows;
}

/** "blocked", or "blocked_crew" when you still share a crew. */
export async function blockPlayer(handle: string): Promise<"blocked" | "blocked_crew" | "failed"> {
  const { data, error } = await supabase.rpc("block_player", { target_handle: handle });
  forget();
  return !error && (data === "blocked" || data === "blocked_crew") ? data : "failed";
}

export async function unblockPlayer(handle: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("unblock_player", { target_handle: handle });
  forget();
  return !error && data === true;
}
