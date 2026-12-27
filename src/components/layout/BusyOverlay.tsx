"use client";

import { useUiText } from "@/components/ui/useUiText";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { AdminLoaderMark } from "@/components/admin/AdminPageLoader";
import { LoaderMark } from "@/components/layout/PageLoader";
import { useAppPathname } from "@/components/providers/MarketProvider";
import { busyLabel, busyUntilLeft, clearBusy, isBusy, onSettle, subscribeBusy } from "@/lib/busy";
import { useBusy } from "@/lib/hooks/useBusy";

/**
 * The one loading screen over the page, up from the click until the result is
 * showing: following a link, saving, deleting, uploading. It draws the same
 * mark in the same place as the loading.tsx screens, so a slow page goes from
 * one to the other without looking like two loaders.
 */
export function BusyOverlay() {
  const t = useUiText();
  const busy = useSyncExternalStore(subscribeBusy, isBusy, () => false);
  const label = useSyncExternalStore(subscribeBusy, busyLabel, () => null);
  const isAdmin = useAppPathname().startsWith("/admin");
  // A refresh or page change is itself a React transition. An empty one begun
  // alongside it finishes with it, which says when the new content is up.
  const [settling, startSettling] = useTransition();
  const [, setTick] = useState(0);

  useEffect(() => {
    onSettle(() => startSettling(() => setTick((n) => n + 1)));
    // Plain GET forms load a whole new page. On window, so it runs after
    // React has had the chance to handle the submit itself.
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      if (!e.defaultPrevented && form.target !== "_blank" && !("download" in form.dataset)) busyUntilLeft();
    };
    // A page restored by the Back button, or a handler that failed without
    // clearing its own flag, mustn't leave the screen covered.
    window.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", clearBusy);
    window.addEventListener("unhandledrejection", clearBusy);
    return () => {
      onSettle(null);
      window.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", clearBusy);
      window.removeEventListener("unhandledrejection", clearBusy);
    };
  }, []);

  if (!busy && !settling) return null;
  return (
    // Above dialogs (z-50), below toasts (z-200).
    <div
      role="status"
      aria-label={t("loading")}
      data-busy-overlay
      data-theme={isAdmin ? "light" : undefined}
      className={`animate-busy-in fixed inset-0 z-[150] flex cursor-wait flex-col items-center justify-center bg-ivory/75 text-charcoal backdrop-blur-[2px] print:hidden ${isAdmin ? "" : "pb-16 pt-28"}`}
    >
      {isAdmin ? <AdminLoaderMark /> : <LoaderMark />}
      {label && <p className="mt-4 max-w-[80vw] text-center text-sm text-charcoal/80 [overflow-wrap:anywhere]">{label}</p>}
    </div>
  );
}

/** Inside a <form> whose action is a server action: shows the overlay while it runs. */
export function FormBusy() {
  useBusy(useFormStatus().pending);
  return null;
}
