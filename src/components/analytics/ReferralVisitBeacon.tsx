"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// Counts a visit to a promoter's referral link (app/api/referral-visit,
// lib/referral-visits.ts) when a page opens with ?ref=<token>. It runs in the
// browser after the page shows, so crawlers and link previews that don't run
// JavaScript aren't counted. It sets nothing on the device and needs no
// consent: the server keeps only a per-day count.
export function ReferralVisitBeacon() {
  const pathname = usePathname();
  const lastSent = useRef<string | null>(null);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("ref");
    if (!token || lastSent.current === token) return; // none, or React's dev double-run
    lastSent.current = token;
    fetch("/api/referral-visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      keepalive: true,
    }).catch(() => {});
  }, [pathname]);

  return null;
}
