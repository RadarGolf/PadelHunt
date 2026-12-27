/** A shared game opened before signing in: kept so finishing sign-in goes back to it. */
let code: string | null = null;
export const keepGameLink = (c: string) => {
  code = c;
};
/** Hands it over once. */
export function takeGameLink(): string | null {
  const c = code;
  code = null;
  return c;
}
