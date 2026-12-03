"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { BadgePin } from "@/components/game";
import { describeScan, type ScanMessage } from "@/lib/scan-result";
import { recordScan } from "./actions";

type Fix = { lat: number; lng: number; accuracy: number } | null;

function getFix(): Promise<Fix> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  });
}

const tones: Record<ScanMessage["tone"], string> = {
  win: "border-brand-400 bg-brand-400/10",
  info: "border-cream/20 bg-cream/5",
  desk: "border-amber-300 bg-amber-300/10",
  error: "border-red-400/60 bg-red-400/10",
};

export function ScanClient({ slug, code, clubName }: { slug: string; code: string; clubName: string }) {
  const [message, setMessage] = useState<ScanMessage | null>(null);
  const [pending, start] = useTransition();

  const collect = () =>
    start(async () => {
      const fix = await getFix();
      const result = await recordScan({
        slug,
        code,
        lat: fix?.lat ?? null,
        lng: fix?.lng ?? null,
        accuracy: fix?.accuracy ?? null,
      });
      setMessage(describeScan(result));
    });

  if (message) {
    return (
      <div role="status" className={`flex flex-col gap-3 rounded-lg border p-6 ${tones[message.tone]}`}>
        <h2 className="text-2xl font-black">{message.title}</h2>
        {message.code && <p className="font-mono text-6xl font-black tracking-[0.3em]">{message.code}</p>}
        <p className="text-cream/80">{message.body}</p>
        {message.xp && <p className="text-3xl font-black text-brand-300">+{message.xp} XP</p>}
        {message.levelUp && (
          <div className="rounded-md bg-orange-500/20 p-3">
            <p className="text-sm uppercase tracking-wide text-orange-300">Level up</p>
            <p className="text-xl font-black">You reached level {message.levelUp.level}!</p>
            {message.levelUp.coins > 0 && (
              <p className="text-sm text-cream/80">
                +{message.levelUp.coins} coins to spend on your PadelHunt page.
              </p>
            )}
          </div>
        )}
        {message.steps?.map((q) => (
          <div key={q.title} className="flex items-center gap-3 rounded-md bg-cream/5 p-3">
            {q.badge && <BadgePin name={q.badge} tier={q.tier} size="sm" />}
            <div>
              <p className="text-sm uppercase tracking-wide text-brand-300">{q.tier} reached</p>
              <p className="font-bold">{q.title}</p>
            </div>
          </div>
        ))}
        {message.completed?.map((q) => (
          <div key={q.title} className="flex items-center gap-3 rounded-md bg-brand-400/15 p-3">
            {q.badge && q.badge_tier && <BadgePin name={q.badge} tier={q.badge_tier} size="sm" />}
            <div>
              <p className="text-sm uppercase tracking-wide text-brand-300">
                {q.cadence === "achievement" ? "Badge earned" : "Quest complete"}
              </p>
              <p className="font-bold">{q.title}</p>
              {q.reward && (
                <p className="text-sm text-cream/80">
                  {q.reward_result === "granted"
                    ? `${q.reward} unlocked. Your code is on your PadelHunt page.`
                    : q.reward_result === "needs_phone"
                      ? `Check your phone number to unlock ${q.reward}.`
                      : `${q.reward} is coming soon.`}
                </p>
              )}
            </div>
          </div>
        ))}
        {message.perk && (
          <div className="rounded-md bg-black/30 p-3">
            <p className="text-sm uppercase tracking-wide text-brand-300">Club perk</p>
            <p className="font-semibold">{message.perk.title}</p>
            {message.perk.details && <p className="text-sm text-cream/70">{message.perk.details}</p>}
            <p className="mt-1 text-xs text-cream/50">Show this screen at the desk.</p>
          </div>
        )}
        <Link href="/me" className="text-brand-300 underline">
          See your collection
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="text-cream/70">
        We&apos;ll check your phone&apos;s location to make sure you&apos;re at {clubName}. It&apos;s only
        used for this check.
      </p>
      <button
        onClick={collect}
        disabled={pending}
        className="rounded-lg bg-brand-400 btn-chunky px-6 py-4 text-lg font-black text-ink-950 disabled:opacity-60"
      >
        {pending ? "Checking your location…" : `Collect ${clubName}`}
      </button>
    </div>
  );
}
