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

/** The same for a match someone wants a guest in. */
let match: string | null = null;
export const keepMatchLink = (c: string) => {
  match = c;
};
export function takeMatchLink(): string | null {
  const c = match;
  match = null;
  return c;
}
