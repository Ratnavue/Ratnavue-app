"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Link2 } from "lucide-react";
import { withReferral } from "@/lib/sales-referrals-shared";

/** For a sales promoter only (the page renders it when the signed-in
 * account has a referral code): copies this item's link with their code
 * on it, so a sale through it is credited to them. */
export function PromoterLinkButton({ token }: { token: string }) {
  const t = useTranslations("productExtras.promoter");
  const [copied, setCopied] = useState(false);

  async function copy() {
    const link = withReferral(window.location.origin + window.location.pathname, token);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable: show the link so it can be copied by hand.
      window.prompt(t("copyPrompt"), link);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/5 px-3 py-1.5 text-xs font-medium text-gold-deep transition-colors hover:bg-gold/10"
    >
      {copied ? <Check size={14} /> : <Link2 size={14} />}
      {copied ? t("copied") : t("copyItem")}
    </button>
  );
}
