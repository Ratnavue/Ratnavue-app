import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getMarket } from "@/lib/market";
import { withMarket } from "@/lib/market-shared";
import { ensureReferralCode } from "@/lib/rewards";
import { getLoyaltySettings } from "@/lib/loyalty-settings";
import { SectionCard, EmptyNote } from "@/components/account/SectionCard";
import { CopyLinkButton } from "@/components/account/CopyLinkButton";
import { Badge } from "@/components/ui/Badge";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.rewards");
  return { title: t("metaTitle") };
}

const REFERRAL_STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  QUALIFIED: "bg-sapphire-soft/15 text-sapphire border-sapphire-soft/30",
  REWARDED: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

// Loyalty points and referrals in one place, marketplace-style: a balance,
// a redeemable history, and a shareable code with who it's brought in so
// far. See lib/rewards.ts for how every number here is actually earned/
// redeemed/paid out.
export default async function RewardsPage() {
  const session = await auth();
  if (!session?.user) return null; // proxy.ts guards this route

  const market = await getMarket();
  const [user, referralCode, transactions, referrals, loyalty] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: session.user.id }, select: { pointsBalance: true } }),
    ensureReferralCode(session.user.id),
    prisma.pointsTransaction.findMany({ where: { userId: session.user.id }, orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.referral.findMany({ where: { referrerId: session.user.id }, orderBy: { createdAt: "desc" }, include: { referee: { select: { name: true, email: true } } } }),
    getLoyaltySettings(),
  ]);

  const [t, locale] = await Promise.all([getTranslations("account.rewards"), getLocale()]);
  const shareHref = withMarket(`/r/${referralCode}`, market);
  const shareUrl = `${process.env.AUTH_URL ?? "http://localhost:3000"}${shareHref}`;

  return (
    <div className="w-full space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
        <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("title")}</h1>
      </div>

      <div className="rounded-xl border border-gold/40 bg-gold/10 p-6">
        <p className="text-xs uppercase tracking-wide text-charcoal/65">{t("balance")}</p>
        <p className="mt-1 font-serif text-4xl text-charcoal">{user.pointsBalance.toLocaleString(locale)} <span className="text-lg font-sans text-charcoal/60">{t("points")}</span></p>
        <p className="mt-2 text-sm text-charcoal/70">
          {loyalty.pointsEnabled
            ? t("earn")
            : t("paused")}
        </p>
      </div>

      <SectionCard title={t("refer")}>
        {loyalty.referralsEnabled ? (
          <div className="space-y-3 p-5">
            <p className="text-sm text-charcoal/70">
              {t("referBody")}
            </p>
            <CopyLinkButton value={shareUrl} />
          </div>
        ) : (
          <EmptyNote>{t("referPaused")}</EmptyNote>
        )}
        {referrals.length === 0 ? (
          loyalty.referralsEnabled && <EmptyNote>{t("noReferrals")}</EmptyNote>
        ) : (
          <div className="divide-y divide-border-subtle px-5 pb-2">
            {referrals.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-charcoal">{r.referee.name ?? r.referee.email}</p>
                  <p className="text-xs text-charcoal/60">{r.createdAt.toLocaleDateString(locale)}</p>
                </div>
                <Badge className={REFERRAL_STATUS_STYLES[r.status] ?? ""}>{t.has(`referralStatus.${r.status}`) ? t(`referralStatus.${r.status}`) : r.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title={t("history")}>
        {transactions.length === 0 ? (
          <EmptyNote>{t("noHistory")}</EmptyNote>
        ) : (
          <div className="divide-y divide-border-subtle px-5">
            {transactions.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="text-charcoal">{t.has(`reasons.${tx.reason}`) ? t(`reasons.${tx.reason}`) : tx.reason}</p>
                  <p className="text-xs text-charcoal/60">{tx.createdAt.toLocaleDateString(locale)}</p>
                </div>
                <p className={tx.amount >= 0 ? "font-medium text-emerald-700" : "font-medium text-charcoal/70"}>
                  {tx.amount >= 0 ? "+" : ""}{tx.amount.toLocaleString(locale)}
                </p>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
