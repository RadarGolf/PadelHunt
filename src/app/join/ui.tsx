import Link from "next/link";

/** Shared look for the club pages: the phone app's blacks, soft-glow orange buttons and panels, no bounce. */
export const btn =
  "btn-glow inline-flex items-center justify-center px-6 py-3.5 text-base font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper disabled:opacity-50";
export const ghost =
  "btn-quiet inline-flex items-center justify-center px-5 py-3 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper";
export const card = "club-panel p-6 sm:p-7";
export const field = "club-field text-base";
export const label = "flex flex-col gap-1.5 text-sm font-semibold";
export const mono = "kicker";

export function Wordmark() {
  return (
    <span className="font-[family-name:var(--font-wordmark)] text-[17px] tracking-[0.06em] text-paper">
      PADEL<span className="text-hunt">HUNT</span>
    </span>
  );
}

const STEPS = ["Claim", "Plan", "Pay", "Your page"];

export function Stepper({ step }: { step: number }) {
  return (
    <ol aria-label="Sign-up steps" className="hidden items-center gap-2.5 sm:flex">
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === step ? "step" : undefined} className="flex items-center gap-2.5">
          {i > 0 && <span aria-hidden className="h-px w-6 bg-ash" />}
          <span
            className={`flex h-[22px] w-[22px] items-center justify-center rounded-full text-xs ${
              i < step ? "bg-ash text-paper" : i === step ? "bg-hunt text-night" : "border border-smoke text-mist"
            }`}
          >
            {i < step ? "✓" : i + 1}
          </span>
          <span className={`text-sm ${i === step ? "text-paper" : "text-mist"}`}>{s}</span>
        </li>
      ))}
    </ol>
  );
}

export function JoinHeader({ step, right }: { step?: number; right?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-ash px-6 py-4">
      <Link href="/" className="flex items-baseline gap-2.5" aria-label="PadelHunt for clubs">
        <Wordmark />
        <span className="font-mono text-[11px] text-mist">FOR CLUBS</span>
      </Link>
      {step !== undefined && <Stepper step={step} />}
      {right}
    </header>
  );
}

export function Pin({ live, className }: { live: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 44 54" className={className} role="img" aria-label={live ? "Orange live pin" : "Grey pin, not live"}>
      <path d="M22 2C11 2 3 10 3 21c0 14 19 31 19 31s19-17 19-31C41 10 33 2 22 2z" fill={live ? "#E85002" : "#646464"} />
      <circle cx="22" cy="21" r="8" fill="#000" />
    </svg>
  );
}

/** Shown for links that don't work (never made, expired or cancelled). */
export function DeadLink({ state }: { state: "missing" | "expired" | "revoked" | "claimed" }) {
  const text = {
    missing: "This link doesn't work. Check you copied all of it, or ask us for a new one.",
    expired: "This link has expired. Reply to the email it came in and we'll send a fresh one.",
    revoked: "This link has been replaced by a newer one. Check your inbox for the latest email from us.",
    claimed: "Someone has already used this link to claim the club. Ask them to add you, or sign in if it was you.",
  }[state];
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-6 py-16">
      <h1 className="text-3xl font-bold">That link isn&apos;t working</h1>
      <p className="text-lg text-mist">{text}</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/sign-in?next=/manage" className={ghost}>Sign in</Link>
        <a href="mailto:hello@padelhunt.co.uk" className={ghost}>Email us</a>
      </div>
    </main>
  );
}
