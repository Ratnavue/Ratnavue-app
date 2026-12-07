import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { CARD_FIRST, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { dealBalance, dealMoney } from "@/lib/payments-shared";
import { SALE_KIND_LABELS, foreignNote, ledgerDate, ledgerMoney, saleCode, saleResult } from "@/lib/trade-shared";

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
  if (sales.length === 0) return <p className="text-sm text-charcoal/65">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className={CARD_TABLE}>
        <thead className={CARD_THEAD}>
          <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
            <th className="px-4 py-3">Sale</th>
            <th className="px-4 py-3">Customer</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3 text-right">Money</th>
            <th className="px-4 py-3 text-right">Profit</th>
          </tr>
        </thead>
        <tbody className={CARD_TBODY}>
          {sales.map((s) => {
            const { owed, currency } = dealBalance(s);
            return (
            <tr key={s.id} className={CARD_TR}>
              <td className={CARD_FIRST}>
                <Link href={`/admin/ledger/${s.id}`} className="text-charcoal hover:text-gold-deep">{s.description}</Link>
                <span className="block text-xs text-charcoal/65">{saleCode(s.number)}{s.receivedLots.length > 0 && " · stones received"}</span>
              </td>
              <td data-label="Customer" className={CARD_TD}>
                {s.customer ? <Link href={`/admin/customers/manual/${s.customer.id}`} className="text-charcoal/75 hover:text-gold-deep">{s.customer.name}</Link> : <span className="text-charcoal/65">Not recorded</span>}
              </td>
              <td data-label="Type" className={`${CARD_TD} text-charcoal/75`}>{SALE_KIND_LABELS[s.kind]}</td>
              <td data-label="Date" className={`${CARD_TD} whitespace-nowrap text-charcoal/75`}>{ledgerDate(s.soldAt)}</td>
              <td data-label="Money" className={`${CARD_TD} whitespace-nowrap tabular-nums text-charcoal lg:text-right`}>
                <span>
                  {ledgerMoney(saleResult(s).money, s.currency)}
                  {foreignNote(s) && <span className="block text-xs text-charcoal/65">{foreignNote(s)}</span>}
                  {s.returnedAmount > 0 && <span className="block text-xs text-charcoal/65">{`After ${ledgerMoney(s.returnedAmount, s.currency)} returned`}</span>}
                  {owed !== 0 && <span className="block text-xs text-red-700">{`${dealMoney(Math.abs(owed), currency)} ${owed > 0 ? "owed" : "to give back"}`}</span>}
                </span>
              </td>
              <td data-label="Profit" className={`${CARD_TD} whitespace-nowrap tabular-nums text-charcoal lg:text-right`}>
                {/* Goods from a lot have their cost on the lot, not here. */}
                {s.stockUses.length > 0 ? <span className="text-charcoal/65">On the lot</span> : ledgerMoney(saleResult(s).profit, s.currency)}
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
