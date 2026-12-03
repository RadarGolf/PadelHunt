import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth";

// Handles both OAuth (?code=) and email link (?token_hash=&type=) sign in.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  // Links from the sign-in email template carry no "next", so land on the player's page.
  const next = safeNext(searchParams.get("next") ?? (searchParams.get("token_hash") ? "/me" : "/"));
  const supabase = await createClient();

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  let error: unknown = null;
  if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code));
  } else if (tokenHash && type) {
    ({ error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type }));
  } else {
    error = new Error("missing code");
  }

  if (error) return NextResponse.redirect(`${origin}/sign-in?error=link`);

  // First sign-in: a quick, skippable welcome (username, home town, a few questions).
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (userId) {
    const { data: prefs } = await supabase
      .from("player_preferences")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (!prefs) return NextResponse.redirect(`${origin}/welcome?next=${encodeURIComponent(next)}`);
  }
  return NextResponse.redirect(`${origin}${next}`);
}
