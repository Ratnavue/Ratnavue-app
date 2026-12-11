"use client";

import { useTranslations } from "next-intl";
import { openCookieSettings } from "@/components/layout/CookieConsent";

/** Opens the cookie banner, for linking to it from text (the privacy page). */
export function CookieSettingsLink({ className }: { className?: string }) {
  const t = useTranslations("cookieConsent");
  return (
    <button type="button" onClick={openCookieSettings} className={className}>
      {t("settings")}
    </button>
  );
}
