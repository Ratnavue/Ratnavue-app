"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Cookie } from "lucide-react";
import { Button } from "@/components/ui/Button";
import Link from "@/components/ui/MarketLink";
import type { ConsentChoice } from "@/lib/consent-shared";

/** Fired by the footer's "Cookie settings" link to bring the banner back. */
export const OPEN_COOKIE_SETTINGS_EVENT = "rv:open-cookie-settings";

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT));
}

// The cookie banner (lib/consent-shared.ts). Shown by itself to visitors who
// have to be asked (EU/EEA, UK, Switzerland) until they answer, and to anyone
// who opens it from the footer. Accept and Reject are equally easy, as the
// rules require; the visitor isn't counted until they accept.
export function CookieConsent({ ask }: { ask: boolean }) {
  const t = useTranslations("cookieConsent");
  const router = useRouter();
  const [open, setOpen] = useState(ask);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, show);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, show);
  }, []);

  if (!open) return null;

  const choose = async (choice: ConsentChoice) => {
    setSaving(true);
    try {
      await fetch("/api/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ choice }) });
    } finally {
      setSaving(false);
      setOpen(false);
      // Re-renders the layout with the answer: the visitor counter comes on
      // (or stays off), and the lite-version offer may now appear.
      router.refresh();
    }
  };

  return (
    <div
      role="dialog"
      aria-labelledby="cookie-consent-title"
      aria-describedby="cookie-consent-body"
      className="fixed inset-x-3 bottom-3 z-[80] mx-auto max-w-2xl rounded-2xl border border-border-subtle bg-surface p-4 text-charcoal shadow-xl sm:p-5"
      style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
    >
      <div className="flex gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold/20 text-gold-deep">
          <Cookie className="h-4 w-4" />
        </span>
        <div>
          <p id="cookie-consent-title" className="font-serif text-lg leading-snug">{t("title")}</p>
          <p id="cookie-consent-body" className="mt-1 text-sm text-charcoal/75">
            {t("body")}{" "}
            <Link href="/privacy" className="text-gold-deep underline hover:text-charcoal">{t("privacyLink")}</Link>
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => choose("essential")}>{t("reject")}</Button>
        <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => choose("all")}>{t("accept")}</Button>
      </div>
    </div>
  );
}
