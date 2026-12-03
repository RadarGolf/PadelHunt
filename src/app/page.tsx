import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-4 py-24">
      <p className="text-sm uppercase tracking-[0.3em] text-brand-300">Coming 2027</p>
      <h1 className="text-5xl font-black leading-tight">PadelHunt</h1>
      <p className="text-lg text-cream/70">
        Hunt down every padel club in the UK. Scan in at partner clubs, complete quests and unlock rewards.
      </p>
      <div>
        <Link href="/sign-in" className="rounded-md bg-brand-400 btn-chunky px-5 py-3 font-semibold text-ink-950">
          Sign in
        </Link>
      </div>
    </main>
  );
}
