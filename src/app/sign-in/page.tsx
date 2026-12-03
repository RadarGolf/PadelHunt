import { Suspense } from "react";
import { safeNext } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { signInWithProvider } from "./actions";
import { EmailForm } from "./email-form";

export const metadata = { title: "Sign in" };

const errors: Record<string, string> = {
  link: "That sign-in link didn't work. It may have expired, been used already, or been opened in a different browser from the one you asked from. Please request a new one.",
  provider: "We couldn't reach that sign-in provider. Please try again.",
};

async function SignInForms({ searchParams }: { searchParams: PageProps<"/sign-in">["searchParams"] }) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : "/");
  const error = typeof params.error === "string" ? errors[params.error] : undefined;
  const providers = publicEnv.NEXT_PUBLIC_AUTH_PROVIDERS;
  return (
    <>
      {error && (
        <p role="alert" className="rounded-md bg-red-500/10 p-3 text-red-300">
          {error}
        </p>
      )}
      {providers.length > 0 && (
        <>
          <form action={signInWithProvider} className="flex flex-col gap-2">
            <input type="hidden" name="next" value={next} />
            {providers.map((p) => (
              <button
                key={p}
                name="provider"
                value={p}
                className="rounded-md border border-white/20 px-4 py-2 font-medium"
              >
                Continue with {p === "google" ? "Google" : "Apple"}
              </button>
            ))}
          </form>
          <div className="text-center text-sm text-white/50">or</div>
        </>
      )}
      <EmailForm next={next} />
    </>
  );
}

export default function SignInPage(props: PageProps<"/sign-in">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-bold">Sign in to PadelHunt</h1>
      <Suspense fallback={<p className="text-white/60">Loading…</p>}>
        <SignInForms searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
