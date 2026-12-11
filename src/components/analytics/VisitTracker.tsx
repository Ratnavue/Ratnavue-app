"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// Counts each page a visitor sees (app/api/track, lib/visits.ts). Runs only
// in a browser, after the page shows, so crawlers that don't run JavaScript
// and prefetched-but-unopened links aren't counted. The root layout leaves
// it out for staff, so the shop's own browsing doesn't count either.
export function VisitTracker() {
  const pathname = usePathname();
  const lastSent = useRef<string | null>(null);

  useEffect(() => {
    // The address bar's path, with its /lk prefix — usePathname can give the
    // rewritten one instead (proxy.ts rewrites /lk/gems to /gems).
    const path = window.location.pathname;
    if (lastSent.current === path) return; // React's dev double-run, or a same-page re-render
    lastSent.current = path;
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
      keepalive: true,
    }).catch(() => {});
  }, [pathname]);

  return null;
}
