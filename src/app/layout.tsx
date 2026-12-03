import { publicEnv } from "@/lib/env";
import type { Metadata } from "next";
import { Bowlby_One, DM_Mono, Familjen_Grotesk } from "next/font/google";
import { Suspense } from "react";
import { AdminLink } from "@/components/admin-link";
import { AppNav } from "@/components/app-nav";
import "./globals.css";

const display = Bowlby_One({ variable: "--font-display", weight: "400", subsets: ["latin"] });
const sans = Familjen_Grotesk({ variable: "--font-body", subsets: ["latin"] });
const mono = DM_Mono({ variable: "--font-code", weight: ["400", "500"], subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_SITE_URL),
  title: { default: "PadelHunt", template: "%s · PadelHunt" },
  description: "Hunt down every padel club in the UK. Scan in, complete quests, unlock rewards.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`${display.variable} ${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-ink-950 text-cream">
        <AppNav
          admin={
            <Suspense fallback={null}>
              <AdminLink className="rounded-md bg-ball px-2.5 py-0.5 text-ink-950 hover:bg-cream" />
            </Suspense>
          }
        />
        {children}
      </body>
    </html>
  );
}
