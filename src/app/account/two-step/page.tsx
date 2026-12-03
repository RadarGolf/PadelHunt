import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUserId, safeNext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CodeForm } from "./code-form";
import { Enroll } from "./enroll";

export const metadata = { title: "Two-step sign-in", robots: { index: false } };

async function TwoStep({ searchParams }: { searchParams: PageProps<"/account/two-step">["searchParams"] }) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : "/admin");
  const userId = await getUserId();
  if (!userId) redirect(`/sign-in?next=${encodeURIComponent(`/account/two-step?next=${next}`)}`);
  const supabase = await createClient();
  const [{ data: claims }, { data: factors }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.auth.mfa.listFactors(),
  ]);
  if (claims?.claims?.aal === "aal2") redirect(next);
  const factor = factors?.totp.find((f) => f.status === "verified");

  if (factor) {
    return (
      <>
        <p className="text-white/70">Open your authenticator app and type the code shown for PadelHunt.</p>
        <CodeForm factorId={factor.id} next={next} submit="Continue" />
        <p className="text-sm text-white/50">
          Lost your phone? Ask another admin to remove your old app in Supabase, under Authentication, then
          Users. You can then set it up again.
        </p>
      </>
    );
  }
  return (
    <>
      <p className="text-white/70">
        Admin and moderator accounts can change the whole site, so they need a code from an authenticator app
        as well as a password or email link. It takes about a minute to set up.
      </p>
      <Enroll next={next} />
    </>
  );
}

export default function TwoStepPage(props: PageProps<"/account/two-step">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-bold">Two-step sign-in</h1>
      <Suspense fallback={<p className="text-white/60">Loading…</p>}>
        <TwoStep searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
