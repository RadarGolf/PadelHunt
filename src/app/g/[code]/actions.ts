"use server";

import { z } from "zod";
import { guestProblem, isGameCode } from "@/lib/game-link";
import { createPublicClient } from "@/lib/supabase/public";

const guest = z.object({ code: z.string().refine(isGameCode), name: z.string().max(200), device: z.uuid(), booked: z.boolean() });

/** Leaves a first name on the host's list. Null when it worked, or a line saying what to fix. */
export async function tellHost(input: z.infer<typeof guest>): Promise<string | null> {
  const ask = guest.safeParse(input);
  if (!ask.success) return guestProblem(null);
  const { data, error } = await createPublicClient().rpc("guest_interested", {
    code: ask.data.code,
    guest_name: ask.data.name,
    device: ask.data.device,
    has_booked: ask.data.booked,
  });
  return guestProblem(error ? null : data);
}

/** Adds one to the club's daily total for links opened or booking taps. No names, nothing about the visitor. */
export async function countLink(code: string, booked: boolean): Promise<void> {
  if (typeof code !== "string" || !isGameCode(code)) return;
  await createPublicClient().rpc("count_game_link", { code, booked: booked === true });
}
