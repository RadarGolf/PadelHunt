export type Metal = "bronze" | "silver" | "gold";

/** The metal a tiered quest's coin shows: the highest step reached (Bronze until then). */
export function questMetal(q: { progress: number; tierTargets?: number[] | null }): Metal | undefined {
  const t = q.tierTargets;
  if (!t?.length) return undefined;
  const reached = (["bronze", "silver", "gold"] as const).filter(
    (_, k) => t[k] != null && q.progress >= t[k]!,
  );
  return reached[reached.length - 1];
}
