import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { ArtisanDialog } from "@/components/admin/ledger/MakingForms";
import { CARD_FIRST, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { moneyByCurrency } from "@/lib/payments-shared";
import { ledgerDate } from "@/lib/trade-shared";

export default async function MakersPage({ searchParams }: PageProps<"/admin/makers">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const contains = { contains: q, mode: "insensitive" as const };
  const makers = await prisma.artisan.findMany({
    where: q ? { OR: [{ name: contains }, { role: contains }, { phone: contains }, { email: contains }] } : {},
    orderBy: { name: "asc" },
    include: { expenses: { select: { amount: true, currency: true, spentAt: true } } },
  });
  const [t, tCommon, locale] = await Promise.all([getTranslations("admin.ledger.makers"), getTranslations("admin.common"), getLocale()]);

  return (
    <div>
      <BackLink href="/admin" label={tCommon("backToDashboard")} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
          <p className="mt-1 text-sm text-charcoal/65">{t("intro")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/making-costs" className="self-center text-sm text-gold-deep underline">{t("makingCosts")}</Link>
          <ArtisanDialog />
        </div>
      </div>
      <div className="mt-4"><AdminSearchBox placeholder={t("search")} /></div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">{t("maker")}</th>
              <th className="px-4 py-3">{t("contact")}</th>
              <th className="px-4 py-3">{t("expenses")}</th>
              <th className="px-4 py-3">{t("lastPaid")}</th>
              <th className="px-4 py-3 text-right">{t("paidInAll")}</th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {makers.map((m) => {
              const last = m.expenses.reduce<Date | null>((d, e) => (!d || e.spentAt > d ? e.spentAt : d), null);
              return (
                <tr key={m.id} className={CARD_TR}>
                  <td className={CARD_FIRST}>
                    <Link href={`/admin/makers/${m.id}`} className="text-charcoal hover:text-gold-deep">{m.name}</Link>
                    {m.role && <span className="block text-xs text-charcoal/65">{m.role}</span>}
                  </td>
                  <td data-label={t("contact")} className={`${CARD_TD} text-charcoal/75 [overflow-wrap:anywhere]`}>{[m.phone, m.email].filter(Boolean).join(" · ") || t("none")}</td>
                  <td data-label={t("expenses")} className={`${CARD_TD} text-charcoal/75`}>{m.expenses.length}</td>
                  <td data-label={t("lastPaid")} className={`${CARD_TD} text-charcoal/75`}>{last ? ledgerDate(last, locale) : t("never")}</td>
                  <td data-label={t("paidInAll")} className={`${CARD_TD} tabular-nums text-charcoal lg:text-right`}>{m.expenses.length > 0 ? moneyByCurrency(m.expenses) : t("nothing")}</td>
                </tr>
              );
            })}
            {makers.length === 0 && (
              <tr className="max-lg:block"><td colSpan={5} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">{q ? t("noMatch") : t("empty")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
