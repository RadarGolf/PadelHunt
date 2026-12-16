"use client";

import { ActionForm } from "@/components/action-form";
import { HomeTownPicker } from "@/components/home-town-picker";
import { SearchPicker } from "@/components/search-picker";
import { searchHomeClubs } from "@/app/welcome/actions";
import { joinWaitlist } from "./actions";

export function WaitlistForm() {
  return (
    <ActionForm action={joinWaitlist} submit="Join the waitlist" pendingLabel="Adding you…" className="club-panel flex flex-col gap-4 p-5">
      <label className="flex flex-col gap-1">
        <span className="text-sm">Email</span>
        <input name="email" type="email" required autoComplete="email" className="club-field" placeholder="you@example.com" />
      </label>
      <HomeTownPicker initial={null} />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm">Clubs you want to collect first (up to 3, optional)</legend>
        {[1, 2, 3].map((n) => (
          <SearchPicker key={n} label={`Club ${n}`} name={`club_${n}`} placeholder="Club name or town" initial={null} search={searchHomeClubs} clearable />
        ))}
      </fieldset>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="consent" required className="mt-1 size-4 accent-[#E85002]" />
        <span>
          Email me when PadelHunt launches. We&apos;ll also tell the clubs you picked how many hunters want them, without
          your name or email. See our <a href="/privacy" className="underline">privacy policy</a>.
        </span>
      </label>
    </ActionForm>
  );
}
