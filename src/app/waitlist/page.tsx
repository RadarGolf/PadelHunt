import type { Metadata } from "next";
import { ClubShell } from "@/app/join/club-shell";
import { WaitlistForm } from "./form";

export const metadata: Metadata = {
  title: "Join the waitlist",
  description: "PadelHunt is coming to iPhone and Android. Join the waitlist and pick the clubs you want to collect first.",
};

export default function Waitlist() {
  return (
    <ClubShell>
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-5 py-12">
        <p className="kicker">Coming to iPhone and Android</p>
        <h1 className="text-4xl">Be first on the hunt</h1>
        <p className="text-[#A7A7A7]">
          Scan in at padel clubs across the UK, collect a coin for every club, finish quests and unlock prizes from
          padel shops. Join the waitlist and pick the clubs you want to collect first. The more hunters want a club,
          the sooner we bring it on board.
        </p>
        <WaitlistForm />
      </main>
    </ClubShell>
  );
}
