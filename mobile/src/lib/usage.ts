/**
 * Counting what gets used. Every tap adds one to a daily total on our own server, with no player, phone or
 * address attached, and anyone can turn it off in Settings. Following a suggestion to a visit is about one
 * player, so that only happens after they've said yes (the server checks too).
 */
import { loadPrefs } from "./prefs";
import { supabase } from "./supabase";

export type Use =
  | "join_welcome" | "join_account" | "join_town" | "join_hunter" | "join_done"
  | "scan_open" | "scan_camera_off" | "scan_wrong_code" | "scan_too_far" | "scan_no_location" | "scan_inaccurate" | "scan_failed"
  | "pro_view" | "pro_start";
export type ClubUse = "club_view" | "club_book" | "club_directions" | "club_website" | "club_contact" | "game_book";

async function send(kind: string, slug?: string) {
  if (!(await loadPrefs()).count) return;
  await supabase.rpc("count_use", slug ? { use_kind: kind, club_slug: slug } : { use_kind: kind });
}

/** Adds one to today's total. Never waits, never fails. */
export const count = (kind: Use) => void send(kind).catch(() => {});
export const countClub = (kind: ClubUse, slug: string) => void send(kind, slug).catch(() => {});

/** The app suggested this club and the player opened it. */
export const noteSuggested = (slug: string, from: "home" | "quest" | "crew" | "plan") =>
  void supabase.rpc("note_suggested_club", { club_slug: slug, came_from: from }).then(() => {}, () => {});
