import { Michroma } from "next/font/google";

const wordmark = Michroma({ variable: "--font-wordmark", weight: "400", subsets: ["latin"] });

/** Wrapper for every club-facing page: the app's black look and the Michroma wordmark font. */
export function ClubShell({ children }: { children: React.ReactNode }) {
  return <div className={`${wordmark.variable} club-theme flex min-h-dvh flex-1 flex-col`}>{children}</div>;
}
