import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { LotDialog } from "@/components/admin/ledger/LotForms";
import { CostRecovered } from "@/components/admin/ledger/Panel";
import { CARD_FIRST, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { Pagination } from "@/components/ui/Pagination";
import { LOT_INCLUDE, resultOfLot } from "@/lib/trade";
import { ledgerDate, ledgerMoney, lotCode, todayInColombo } from "@/lib/trade-shared";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;

export default async function LotsPage({ searchParams }: PageProps<"/admin/lots">) {
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const contains = { contains: q, mode: "insensitive" as const };
  const where = q ? { OR: [{ name: contains }, { note: contains }] } : {};
  const [lots, total] = await Promise.all([
    prisma.stockLot.findMany({ where, orderBy: { number: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: LOT_INCLUDE }),
    prisma.stockLot.count({ where }),
  ]);

  return (
    <div>
      <BackLink href="/admin" label="Back to Dashboard" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">Lots</h1>
          <p className="mt-1 text-sm text-charcoal/65">Stock you bought or received, what it cost and what it has brought in.</p>
        </div>
        <LotDialog today={todayInColombo()} buttonLabel="Add a lot" />
      </div>
      <div className="mt-4"><AdminSearchBox placeholder="Search by name or note..." /></div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">Lot</th>
              <th className="px-4 py-3">Pieces</th>
              <th className="px-4 py-3 text-right">Est. value</th>
              <th className="px-4 py-3 text-right">Cost</th>
              <th className="px-4 py-3 text-right">Earned</th>
              <th className="px-4 py-3 text-right">Profit so far</th>
              <th className="px-4 py-3">Cost recovered</th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {lots.map((lot) => {
              const r = resultOfLot(lot);
              return (
                <tr key={lot.id} className={CARD_TR}>
                  <td className={CARD_FIRST}>
                    <Link href={`/admin/lots/${lot.id}`} className="text-charcoal hover:text-gold-deep">{lot.name}</Link>
                    <span className="block text-xs text-charcoal/65">{lotCode(lot.number)} · {ledgerDate(lot.acquiredAt)}{lot.receivedFromSale && " · received on a sale"}</span>
                  </td>
                  <td data-label="Pieces" className={`${CARD_TD} text-charcoal/75`}>{lot.quantity ?? "Not set"}</td>
                  <td data-label="Est. value" className={`${CARD_TD} whitespace-nowrap tabular-nums text-charcoal/75 lg:text-right`}>{lot.estimatedValue === null ? "Not set" : ledgerMoney(lot.estimatedValue, lot.currency)}</td>
                  <td data-label="Cost" className={`${CARD_TD} whitespace-nowrap tabular-nums text-charcoal lg:text-right`}>{ledgerMoney(r.cost, lot.currency)}</td>
                  <td data-label="Earned" className={`${CARD_TD} whitespace-nowrap tabular-nums text-charcoal lg:text-right`}>
                    {ledgerMoney(r.earned, lot.currency)}{r.otherEarned && ` + ${ledgerMoney(r.otherEarned.amount, r.otherEarned.currency)}`}
                  </td>
                  <td data-label="Profit so far" className={cn(CARD_TD, "whitespace-nowrap tabular-nums lg:text-right", r.profit < 0 ? "text-red-700" : "text-charcoal")}>{ledgerMoney(r.profit, lot.currency)}</td>
                  <td data-label="Cost recovered" className={CARD_TD}><CostRecovered cost={r.cost} earned={r.earned} /></td>
                </tr>
              );
            })}
            {lots.length === 0 && (
              <tr className="max-lg:block"><td colSpan={7} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">{q ? "No lots match that search." : "No lots yet."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination currentPage={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} searchParams={sp} />
    </div>
  );
}
