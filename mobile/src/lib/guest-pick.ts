import type { Figure } from "./compete";

/** Who was picked on Find a guest, on its way back to the page that asked. A link stands in for someone who isn't on the app yet. */
export type Guest = { kind: "player"; player: Figure } | { kind: "link" };
let picked: Guest | null = null;
export const givePick = (g: Guest) => {
  picked = g;
};
export function takePick(): Guest | null {
  const g = picked;
  picked = null;
  return g;
}
