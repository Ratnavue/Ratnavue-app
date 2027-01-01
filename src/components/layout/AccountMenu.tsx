"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/MarketLink";
import PlainLink from "next/link";
import { useAppPathname, useMarket } from "@/components/providers/MarketProvider";
import { User, ChevronDown, Link2, Check } from "lucide-react";
import { withMarket } from "@/lib/market-shared";
import { withReferral } from "@/lib/sales-referrals-shared";
import { signOutAction } from "@/actions/auth";
import { cn } from "@/lib/utils";
import { FormBusy } from "@/components/layout/BusyOverlay";

// Shared with Navbar's mobile menu (its account section mirrors this same
// list) so the two can't drift apart. label is a key under account.nav.
export const ACCOUNT_MENU_LINKS = [
  { href: "/", label: "home" },
  { href: "/account", label: "myAccount" },
  { href: "/account/orders", label: "orders" },
  { href: "/account/messages", label: "messages" },
  { href: "/account/retail-cart", label: "myCart" },
  { href: "/account/wishlist", label: "myWishlist" },
  { href: "/account/sourcing", label: "sourcing" },
  { href: "/account/custom-designs", label: "designs" },
  { href: "/account/quotes", label: "quotes" },
  { href: "/account/email-preferences", label: "emailPrefs" },
  { href: "/account/change-password", label: "changePassword" },
] as const;

export function AccountMenu({
  user,
  transparent,
  compact = false,
  nameFrom2xl = false,
}: {
  user: { name?: string | null; hasAdminAccess?: boolean; referralToken?: string | null };
  transparent: boolean;
  /** Icon only, no name/chevron — for the mobile icon row, which is
   * already packing cart/bell/store/language/hamburger into one line
   * with real width constraints the desktop row doesn't have. */
  compact?: boolean;
  /** Show the first name only from 2xl — the desktop header's tight
   * 1400–1535px range has no room for a long name. The name stays the
   * button's accessible label either way. */
  nameFrom2xl?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = useAppPathname();
  const t = useTranslations("account.nav");
  const market = useMarket();
  const [copied, setCopied] = useState(false);

  // A sales promoter's own link: this storefront's home page with their code.
  async function copyReferralLink(token: string) {
    const link = withReferral(window.location.origin + withMarket("/", market), token);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t("copyReferralPrompt"), link);
    }
  }

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={compact || nameFrom2xl ? (user.name?.split(" ")[0] ?? t("label")) : undefined}
        className={cn(
          "flex items-center gap-2 whitespace-nowrap text-sm transition-colors duration-300",
          transparent ? "text-cream/85 hover:text-cream" : "text-charcoal/80 hover:text-charcoal",
        )}
      >
        <User size={compact ? 21 : 16} />
        {!compact && (
          <>
            <span className={cn("max-w-[8rem] truncate", nameFrom2xl && "hidden 2xl:inline")}>{user.name?.split(" ")[0] ?? t("label")}</span>
            <ChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} />
          </>
        )}
      </button>

      {open && (
        <div className="animate-pop-in absolute right-0 top-full mt-2 w-56 rounded-lg border border-border-subtle bg-surface py-1.5 shadow-lg">
          {ACCOUNT_MENU_LINKS.map((link) => {
            const active = pathname === link.href;
            // Already there — showing it as a plain (non-Link) element
            // styled like its own hover state means clicking it can't
            // fire a redundant navigation/refresh, and the permanent
            // highlight itself communicates "you're here" without
            // needing to actually click to find out.
            if (active) {
              return (
                <span
                  key={link.href}
                  aria-current="page"
                  className="block cursor-default bg-ivory-soft px-4 py-2 text-sm font-medium text-charcoal"
                >
                  {t(link.label)}
                </span>
              );
            }
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="block px-4 py-2 text-sm text-charcoal/80 hover:bg-ivory-soft hover:text-charcoal"
              >
                {t(link.label)}
              </Link>
            );
          })}
          {user.referralToken && (
            <button
              type="button"
              onClick={() => copyReferralLink(user.referralToken!)}
              className="mt-1 flex w-full items-center gap-2 border-t border-border-subtle px-4 py-2 pt-3 text-left text-sm font-medium text-gold-deep hover:bg-ivory-soft"
            >
              {copied ? <Check size={14} /> : <Link2 size={14} />}
              {copied ? t("referralCopied") : t("copyReferral")}
            </button>
          )}
          {user.hasAdminAccess && (
            // Admin isn't part of either storefront, so this is a plain
            // (non-market-prefixed) link.
            <PlainLink
              href="/admin"
              onClick={() => setOpen(false)}
              className="mt-1 block border-t border-border-subtle px-4 py-2 pt-3 text-sm font-medium text-charcoal hover:bg-ivory-soft"
            >
              {t("adminPortal")}
            </PlainLink>
          )}
          <form action={signOutAction} className="border-t border-border-subtle mt-1 pt-1">
            <FormBusy />
            <button type="submit" className="block w-full px-4 py-2 text-left text-sm text-charcoal/60 hover:bg-ivory-soft hover:text-charcoal">
              {t("signOut")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
