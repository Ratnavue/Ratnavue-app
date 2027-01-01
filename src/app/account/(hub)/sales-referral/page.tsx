import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { summarizePromoterCommissions } from "@/lib/sales-referrals";
import { CopyLinkButton } from "@/components/account/CopyLinkButton";
import { RequestPayoutButton } from "@/components/account/RequestPayoutButton";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.salesReferral");
  return { title: t("title") };
}

export default async function SalesReferralPage() {
  const session = await auth();
  if (!session?.user) return null; // the hub layout already guards this

  const promoter = await prisma.salesReferralPromoter.findUnique({
    where: { userId: session.user.id },
    include: {
      commissions: {
        include: { order: { select: { orderNumber: true, paidAt: true } }, payoutRequest: { select: { status: true } } },
        orderBy: { createdAt: "desc" },
      },
      // Items out with them now (lib/promoter-memos.ts), read-only here.
      memos: {
        where: { items: { some: { status: "OUT" } } },
        include: { items: { where: { status: "OUT" } } },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  // No nav link points here unless this exists (AccountSidebar's
  // showSalesReferral), but a direct visit otherwise has nothing to show.
  if (!promoter) notFound();

  const [t, tAccount, locale] = await Promise.all([getTranslations("account.salesReferral"), getTranslations("account.rewards"), getLocale()]);
  const appUrl = process.env.AUTH_URL ?? "http://localhost:3000";
  const link = `${appUrl}/?ref=${promoter.token}`;
  const now = new Date();

  const totals = summarizePromoterCommissions(promoter.commissions, now);

  return (
    <div>
      <p className="text-xs uppercase tracking-widest text-gold-deep">{tAccount("kicker")}</p>
      <h1 className="mt-2 font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-2 text-sm text-charcoal/70">
        {t("intro", { rate: promoter.commissionRate })}
      </p>

      <div className="mt-6">
        <CopyLinkButton value={link} />
        {!promoter.active && <p className="mt-2 text-sm text-red-700">{t("deactivated")}</p>}
      </div>

      {totals.length > 0 && (
        <div className="mt-6 space-y-3">
          {totals.map((tot) => (
            <div key={tot.currency} className="rounded-xl border border-border-subtle bg-surface p-4">
              <p className="text-sm text-charcoal">
                <span className="font-medium">{tot.currency}</span> — {t("totals", { earned: tot.earned.toFixed(2), pending: tot.pending.toFixed(2), requested: tot.requested.toFixed(2), paid: tot.paid.toFixed(2) })}
              </p>
              <div className="mt-3">
                {tot.eligible > 0 ? (
                  <RequestPayoutButton currency={tot.currency} amount={tot.eligible} />
                ) : (
                  <p className="text-xs text-charcoal/55">{t("nothingEligible")}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {promoter.memos.length > 0 && (
        <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("holding.title")}</p>
          <p className="mt-1 text-sm text-charcoal/60">{t("holding.intro")}</p>
          <ul className="mt-3 space-y-3 text-sm text-charcoal/75">
            {promoter.memos.map((m) => {
              const overdue = m.dueBack != null && m.dueBack < now;
              return (
                <li key={m.id}>
                  <p className="font-medium text-charcoal">{m.number} · {m.customerName}</p>
                  <p className={`text-xs ${overdue ? "font-medium text-red-700" : "text-charcoal/55"}`}>
                    {t("holding.outOn", { date: m.createdAt.toLocaleDateString(locale) })}
                    {m.dueBack && ` · ${overdue ? t("holding.overdue", { date: m.dueBack.toLocaleDateString(locale) }) : t("holding.dueOn", { date: m.dueBack.toLocaleDateString(locale) })}`}
                  </p>
                  <ul className="mt-1 list-disc pl-5">
                    {m.items.map((i) => (
                      <li key={i.id}>{i.label}{i.description ? ` — ${i.description}` : ""}</li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("attributed")}</p>
        {promoter.commissions.length === 0 ? (
          <p className="mt-2 text-sm text-charcoal/55">{t("none")}</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm text-charcoal/75">
            {promoter.commissions.map((c) => (
              <li key={c.id}>
                {c.order.orderNumber} — {c.order.paidAt ? new Date(c.order.paidAt).toLocaleDateString(locale) : "—"} — <span className="font-medium text-charcoal">{c.currency} {c.commissionAmount.toFixed(2)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
