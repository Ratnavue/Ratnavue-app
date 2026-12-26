import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { Prisma } from "@prisma/client";
import { CARD_FIRST, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { dealBalance, dealMoney } from "@/lib/payments-shared";
import { foreignNote, ledgerDate, ledgerMoney, saleCode, saleResult } from "@/lib/trade-shared";

/** What a sale needs loaded to be a row here. */
export const SALE_ROW = {
  expenses: { select: { amount: true } },
  receivedLots: { select: { amount: true } },
  stockUses: { select: { id: true } },
  payments: { select: { amount: true } },
  returns: { select: { amount: true } },
  customer: { select: { id: true, name: true } },
} satisfies Prisma.TradeSaleInclude;

type SaleRow = Prisma.TradeSaleGetPayload<{ include: typeof SALE_ROW }>;

export function SalesTable({ sales, empty }: { sales: SaleRow[]; empty: string }) {
  const t = useTranslations("admin.ledger.salesTable");
  const tc = useTranslations("admin.ledger.common");
  const locale = useLocale();
  if (sales.length === 0) return <p className="text-sm text-charcoal/65">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className={CARD_TABLE}>
        <thead className={CARD_THEAD}>
          <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
            <th className="px-4 py-3">{t("sale")}</th>
            <th className="px-4 py-3">{t("customer")}</th>
            <th className="px-4 py-3">{t("type")}</th>
            <th className="px-4 py-3">{t("date")}</th>
            <th className="px-4 py-3 text-right">{t("money")}</th>
            <th className="px-4 py-3 text-right">{t("profit")}</th>
          </tr>
        </thead>
        <tbody className={CARD_TBODY}>
          {sales.map((s) => {
            const { owed, currency } = dealBalance(s);
            return (
            <tr key={s.id} className={CARD_TR}>
              <td className={CARD_FIRST}>
                <Link href={`/admin/ledger/${s.id}`} className="text-charcoal hover:text-gold-deep">{s.description}</Link>
                <span className="block text-xs text-charcoal/65">{saleCode(s.number)}{s.receivedLots.length > 0 && ` · ${t("stonesReceived")}`}</span>
              </td>
              <td data-label={t("customer")} className={CARD_TD}>
                {s.customer ? <Link href={`/admin/customers/manual/${s.customer.id}`} className="text-charcoal/75 hover:text-gold-deep">{s.customer.name}</Link> : <span className="text-charcoal/65">{t("notRecorded")}</span>}
              </td>
              <td data-label={t("type")} className={`${CARD_TD} text-charcoal/75`}>{tc(`kind.${s.kind}`)}</td>
              <td data-label={t("date")} className={`${CARD_TD} whitespace-nowrap text-charcoal/75`}>{ledgerDate(s.soldAt, locale)}</td>
              <td data-label={t("money")} className={`${CARD_TD} whitespace-nowrap tabular-nums text-charcoal lg:text-right`}>
                <span>
                  {ledgerMoney(saleResult(s).money, s.currency)}
                  {foreignNote(s) && <span className="block text-xs text-charcoal/65">{foreignNote(s)}</span>}
                  {s.returnedAmount > 0 && <span className="block text-xs text-charcoal/65">{t("afterReturned", { amount: ledgerMoney(s.returnedAmount, s.currency) })}</span>}
                  {owed !== 0 && <span className="block text-xs text-red-700">{owed > 0 ? t("owed", { amount: dealMoney(Math.abs(owed), currency) }) : t("toGiveBack", { amount: dealMoney(Math.abs(owed), currency) })}</span>}
                </span>
              </td>
              <td data-label={t("profit")} className={`${CARD_TD} whitespace-nowrap tabular-nums text-charcoal lg:text-right`}>
                {/* Goods from a lot have their cost on the lot, not here. */}
                {s.stockUses.length > 0 ? <span className="text-charcoal/65">{t("onLot")}</span> : ledgerMoney(saleResult(s).profit, s.currency)}
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
