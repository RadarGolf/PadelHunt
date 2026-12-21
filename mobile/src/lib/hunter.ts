import { router } from "expo-router";

/** Opens a hunter's profile. Your own head opens Me instead (Sam, 21 Dec). */
export function openHunter(handle: string | null | undefined, me?: boolean) {
  if (me) return router.push("/me");
  if (!handle) return;
  router.push({ pathname: "/u/[handle]", params: { handle } });
}
