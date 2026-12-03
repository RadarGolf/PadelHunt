"use client";

import { useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/** The invite link with a copy button, and the phone's share sheet where there is one. */
export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const canShare = useSyncExternalStore(
    noSubscribe,
    () => "share" in navigator,
    () => false,
  );
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <input
        readOnly
        value={url}
        aria-label="Your invite link"
        onFocus={(e) => e.currentTarget.select()}
        className="min-w-0 flex-1 rounded-md border border-cream/20 bg-cream/5 px-3 py-2 text-sm"
      />
      <div className="flex gap-2">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              setCopied(false);
            }
          }}
          className="rounded-md bg-brand-400 btn-chunky px-4 py-2 text-sm font-semibold text-ink-950"
        >
          {copied ? "Copied" : "Copy link"}
        </button>
        {canShare && (
          <button
            type="button"
            onClick={() => navigator.share({ title: "Join me on PadelHunt", url }).catch(() => {})}
            className="rounded-md border border-cream/20 px-4 py-2 text-sm font-semibold"
          >
            Share
          </button>
        )}
      </div>
    </div>
  );
}
