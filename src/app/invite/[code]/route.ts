import { NextResponse, type NextRequest } from "next/server";
import { INVITE_COOKIE } from "@/lib/landing";
import { createClient } from "@/lib/supabase/server";

/** A friend's invite link. Signed in: become friends now. Signed out: remember it through sign-up. */
export async function GET(request: NextRequest, { params }: RouteContext<"/invite/[code]">) {
  const { code } = await params;
  const { origin } = request.nextUrl;
  const clean = code.toLowerCase();
  if (!/^[a-f0-9]{6,32}$/.test(clean)) return NextResponse.redirect(`${origin}/`);

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (claims?.claims?.sub) {
    const { data: handle } = await supabase.rpc("accept_invite", { code: clean });
    const to = handle ? `/friends?joined=${encodeURIComponent(handle)}` : "/friends";
    return NextResponse.redirect(`${origin}${to}`);
  }

  const res = NextResponse.redirect(`${origin}/sign-in?mode=sign-up&next=/friends`);
  res.cookies.set(INVITE_COOKIE, clean, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https:"),
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return res;
}
