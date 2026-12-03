/** Password rules for email-and-password accounts. Supabase enforces the same minimum. */
export const PASSWORD_MIN = 7;
// bcrypt, which Supabase uses, ignores anything after 72 bytes.
export const PASSWORD_MAX = 72;

/** Returns a sentence to show the person, or null when the password is fine. */
export function passwordProblem(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0) return "Enter a password.";
  if (value.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (new TextEncoder().encode(value).length > PASSWORD_MAX)
    return "That password is too long. Use 72 characters or fewer.";
  if (value.trim().length === 0) return "A password can't be only spaces.";
  return null;
}

export const SIGN_IN_MODES = ["sign-in", "sign-up", "reset", "link"] as const;
export type SignInMode = (typeof SIGN_IN_MODES)[number];

export function signInMode(value: unknown): SignInMode {
  return SIGN_IN_MODES.includes(value as SignInMode) ? (value as SignInMode) : "sign-in";
}
