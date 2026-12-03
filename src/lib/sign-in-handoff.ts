import { NextResponse, type NextRequest } from "next/server";

/**
 * Sign-in links should land on /auth/callback, but if Supabase sends someone to another page
 * (for example the bare site address, when the callback isn't on its allowed list), the
 * sign-in details arrive there instead. Pass them on so the sign-in still completes.
 */
export function signInHandoff(request: NextRequest): NextResponse | null {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname.startsWith("/auth/")) return null;
  if (searchParams.has("code") || searchParams.has("token_hash")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    if (!searchParams.has("next")) url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  // Expired or already-used links come back with an error in the address.
  if (searchParams.has("error_code") && pathname !== "/sign-in") {
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    url.search = "?error=link";
    return NextResponse.redirect(url);
  }
  return null;
}
