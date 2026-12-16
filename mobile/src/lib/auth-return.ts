/** Reads the tokens (or PKCE code) Supabase sends back to padelhunt://auth after Google sign-in. */
export function authReturn(url: string): { access_token: string; refresh_token: string } | { code: string } | { error: string } | null {
  const q = new URLSearchParams([url.split("#")[1] ?? "", url.split("?")[1]?.split("#")[0] ?? ""].filter(Boolean).join("&"));
  const err = q.get("error_description") ?? q.get("error");
  if (err) return { error: err };
  const access_token = q.get("access_token");
  const refresh_token = q.get("refresh_token");
  if (access_token && refresh_token) return { access_token, refresh_token };
  const code = q.get("code");
  return code ? { code } : null;
}
