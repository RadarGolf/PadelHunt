import { Michroma } from "next/font/google";

const wordmark = Michroma({ variable: "--font-wordmark", weight: "400", subsets: ["latin"] });

/** The club sign-up journey: its own black look, no player tab bar. */
export default function JoinLayout({ children }: LayoutProps<"/join">) {
  return (
    <div className={`${wordmark.variable} join-shell flex min-h-dvh flex-1 flex-col bg-night text-paper`}>
      {children}
    </div>
  );
}
