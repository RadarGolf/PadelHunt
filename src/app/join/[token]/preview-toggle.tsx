"use client";

import { useState } from "react";
import { Pin } from "../ui";

/** "How players see you now" vs "Once you're live", on a phone-shaped card. */
export function PreviewToggle({ name, wants }: { name: string; wants: number }) {
  const [live, setLive] = useState(false);
  const tab = (on: boolean) =>
    `rounded-full px-3.5 py-2.5 text-[13px] font-semibold transition-colors ${on ? "bg-paper text-night" : "text-mist hover:text-paper"}`;
  return (
    <div className="flex flex-col items-center gap-4">
      <div role="group" aria-label="Preview" className="flex rounded-full bg-soot p-1">
        <button type="button" aria-pressed={!live} onClick={() => setLive(false)} className={tab(!live)}>
          How players see you now
        </button>
        <button type="button" aria-pressed={live} onClick={() => setLive(true)} className={tab(live)}>
          Once you&apos;re live
        </button>
      </div>
      <div className="w-80 max-w-full rounded-[36px] border border-ash bg-coal p-3">
        <div className="overflow-hidden rounded-[26px] bg-night">
          <div className="relative flex h-[150px] items-center justify-center bg-[#141414]">
            <svg aria-hidden viewBox="0 0 296 150" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
              <path d="M0 40 L120 70 L296 30 M40 150 L90 0 M180 150 L230 0 M0 110 L296 120" stroke="#262626" strokeWidth="6" fill="none" />
            </svg>
            <Pin live={live} className="relative h-[54px] w-11" />
          </div>
          <div className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-lg font-bold">{name}</span>
              {live ? (
                <span className="rounded-full bg-hunt px-2 py-1 font-mono text-[11px] text-night">LIVE</span>
              ) : (
                <span className="rounded-full border border-smoke px-2 py-1 font-mono text-[11px] text-mist">NOT LIVE YET</span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(live ? ["Courts", "Bar", "+4"] : ["", "", ""]).map((t, i) => (
                <div key={i} className={`flex h-14 items-end rounded-lg p-1 text-[10px] ${live ? "bg-[#2a2a2a]" : "bg-[#141414]"}`}>
                  {t}
                </div>
              ))}
            </div>
            {live ? (
              <>
                <span className="text-[13px] text-mist">Your courts, hours, photos and links</span>
                <div className="grid grid-cols-2 gap-2">
                  <span className="rounded-full bg-hunt py-2.5 text-center text-sm font-bold text-night">Book here</span>
                  <span className="rounded-full border border-smoke py-2.5 text-center text-sm font-semibold">Scan to collect</span>
                </div>
              </>
            ) : (
              <>
                <span className="text-[13px] text-mist">No photos, hours or booking link. This club can&apos;t be collected.</span>
                <span className="rounded-full border border-smoke py-2.5 text-center text-sm font-semibold">
                  I want to collect this{wants > 0 ? ` · ${wants}` : ""}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
