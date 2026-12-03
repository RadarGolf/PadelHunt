import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { getUserId } from "@/lib/auth";
import { PASSWORD_MIN } from "@/lib/password";
import { setPassword } from "./actions";

export const metadata = { title: "Your password", robots: { index: false } };

const field = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2";

async function PasswordForm() {
  if (!(await getUserId())) redirect("/sign-in?mode=reset");
  return (
    <ActionForm action={setPassword} submit="Save password">
      <label className="flex flex-col gap-1 text-sm font-medium">
        New password
        <input
          name="password"
          type="password"
          required
          minLength={PASSWORD_MIN}
          maxLength={72}
          autoComplete="new-password"
          className={`${field} font-normal`}
        />
        <span className="font-normal text-cream/50">At least {PASSWORD_MIN} characters.</span>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Type it again
        <input
          name="confirm"
          type="password"
          required
          minLength={PASSWORD_MIN}
          maxLength={72}
          autoComplete="new-password"
          className={`${field} font-normal`}
        />
      </label>
    </ActionForm>
  );
}

export default function PasswordPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-bold">Choose a password</h1>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <PasswordForm />
      </Suspense>
      <Link href="/me" className="text-sm text-brand-300 underline">
        Go to your PadelHunt
      </Link>
    </main>
  );
}
