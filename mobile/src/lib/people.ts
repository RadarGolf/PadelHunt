/** The bits every page of people and games reads the same way. */
import { avatarUri } from "./character";

export type RawPerson = { handle: string; name?: string | null; me?: boolean; head_path?: string | null };
export type RawFull = RawPerson & { full_path: string | null };
/** Someone in a game or a crew. `head` is a full address, ready to show. */
export type Player = { handle: string; name: string | null; me: boolean; head: string | null };
/** The same, with their whole hunter. */
export type Figure = Player & { full: string | null };

export const person = (p: RawPerson): Player => ({ handle: p.handle, name: p.name ?? null, me: !!p.me, head: p.head_path ? avatarUri(p.head_path) : null });
export const standing = (p: RawFull): Figure => ({ ...person(p), full: p.full_path ? avatarUri(p.full_path) : null });

export async function ask<T>(call: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await call;
  if (error) throw new Error(error.message);
  return data as T;
}
