"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** After returning from Stripe, re-check the status a few times (the webhook may arrive a moment later). */
export function AutoRefresh({ times = 6, everyMs = 2500 }: { times?: number; everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      router.refresh();
      if (n >= times) clearInterval(id);
    }, everyMs);
    return () => clearInterval(id);
  }, [router, times, everyMs]);
  return null;
}
