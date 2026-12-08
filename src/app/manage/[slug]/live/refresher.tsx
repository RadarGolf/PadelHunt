"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Stripe tells us about a payment a few seconds after the club lands here; check again until it has. */
export function Refresher({ every = 3000, times = 20 }: { every?: number; times?: number }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      if (n > times) clearInterval(id);
      else router.refresh();
    }, every);
    return () => clearInterval(id);
  }, [router, every, times]);
  return null;
}
