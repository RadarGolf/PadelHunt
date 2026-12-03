"use client";

import { useState, useTransition } from "react";
import { startTwoStep, type Enrollment } from "./actions";
import { CodeForm } from "./code-form";

/** Step 1: show a QR code for the authenticator app. Step 2: confirm with a code from it. */
export function Enroll({ next }: { next: string }) {
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [pending, start] = useTransition();
  if (!enrollment?.factorId) {
    return (
      <div className="flex flex-col gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => setEnrollment(await startTwoStep()))}
          className="rounded-md bg-brand-400 btn-chunky px-4 py-2 font-semibold text-ink-950 disabled:opacity-60"
        >
          {pending ? "Starting…" : "Set up two-step sign-in"}
        </button>
        {enrollment?.error && (
          <p role="alert" className="text-sm text-red-400">
            {enrollment.error}
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-cream/80">
        <li>
          Open an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or
          1Password.
        </li>
        <li>Add an account and scan this code.</li>
        <li>Type the 6-digit code the app shows.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element -- Supabase returns the QR code as an inline SVG data URL */}
      <img
        src={enrollment.qr}
        alt="QR code to add PadelHunt to your authenticator app"
        width={192}
        height={192}
        className="rounded-md bg-white p-2"
      />
      <details className="text-sm text-cream/70">
        <summary className="cursor-pointer">Can&apos;t scan it?</summary>
        <p className="mt-2">
          Choose &ldquo;enter a setup key&rdquo; in your app and type:{" "}
          <code className="break-all rounded bg-cream/10 px-1 py-0.5 font-mono text-cream">
            {enrollment.secret}
          </code>
        </p>
      </details>
      <CodeForm factorId={enrollment.factorId} next={next} submit="Turn on two-step sign-in" />
    </div>
  );
}
