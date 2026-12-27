"use client";

import { useAppPathname } from "@/components/providers/MarketProvider";
import { useTranslations } from "next-intl";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/layout/Breadcrumbs";

// URL segment → key under account.nav.
const LABELS: Record<string, string> = {
  orders: "orders",
  messages: "messages",
  support: "support",
  "retail-cart": "retailCart",
  cart: "quotePayments",
  sourcing: "sourcing",
  "custom-designs": "designs",
  quotes: "quotes",
  rewards: "rewards",
  business: "business",
  "sales-referral": "salesReferral",
  wishlist: "wishlist",
  "change-password": "changePassword",
  "email-preferences": "emailPrefs",
  dig: "dig",
};

// One trail for every signed-in account page, derived from the URL, so a new
// account page gets one for free (an unknown id-like segment reads "Details").
export function AccountBreadcrumbs() {
  const pathname = useAppPathname();
  const t = useTranslations("account");
  const segments = pathname.split("/").filter(Boolean).slice(1); // drop "account"

  const items: BreadcrumbItem[] = [{ label: t("nav.home"), href: "/" }];
  if (segments.length === 0) {
    items.push({ label: t("nav.myAccount") });
  } else {
    items.push({ label: t("nav.myAccount"), href: "/account" });
    segments.forEach((seg, i) => {
      const isLast = i === segments.length - 1;
      const label = LABELS[seg] ? t(`nav.${LABELS[seg]}`) : t("details");
      items.push(isLast ? { label } : { label, href: "/account/" + segments.slice(0, i + 1).join("/") });
    });
  }

  return <Breadcrumbs items={items} />;
}
