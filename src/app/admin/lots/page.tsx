import Link from "next/link";
import { BackLink } from "@/components/admin/BackLink";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { LotDialog } from "@/components/admin/ledger/LotForms";
import { CostRecovered } from "@/components/admin/ledger/Panel";
import { CARD_FIRST, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { Pagination } from "@/components/ui/Pagination";
import { getStockBook } from "@/lib/stock";
import { formatQuantities } from "@/lib/stock-shared";
import { dealBalance, dealMoney, stageLabel } from "@/lib/payments-shared";
import { getLatestRates, getSupplierOptions } from "@/lib/trade";
import { foreignNote, ledgerDate, ledgerMoney, lotCode, todayInColombo } from "@/lib/trade-shared";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;

export default async function LotsPage({ searchParams }: PageProps<"/admin/lots">) {
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  // A lot's figures depend on the others (a deal can use several), so they're
  // all worked out and then searched.
  const [book, latestRates, suppliers] = await Promise.all([getStockBook(), getLatestRates(), getSupplierOptions()]);
  const matches = book.lots.filter((lot) => [lot.name, lot.note, lot.supplier?.name, lot.trackingNo, lotCode(lot.number), ...lot.stockItems.map((i) => i.name)].some((text) => text?.toLowerCase().includes(q.toLowerCase())));
  const lots = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div>
      <BackLink href="/admin" label="Back to Dashboard" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">Lots</h1>
          <p className="mt-1 text-sm text-charcoal/65">Stock you bought or received, what it cost and what it has brought in.</p>
        </div>
        <LotDialog today={todayInColombo()} latestRates={latestRates} suppliers={suppliers} buttonLabel="Add a lot" />
      </div>
      <div className="mt-4"><AdminSearchBox placeholder="Search by lot, stone or supplier..." /></div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">Lot</th>
              <th className="px-4 py-3">Left</th>
              <th className="px-4 py-3 text-right">Est. value</th>
              <th className="px-4 py-3 text-right">Cost</th>
              <th className="px-4 py-3 text-right">Earned</th>
              <th className="px-4 py-3 text-right">Profit so far</th>
              <th className="px-4 py-3">Cost recovered</th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {lots.map((lot) => {
              const r = lot.result;
              const { owed, currency } = dealBalance(lot);
              return (
                <tr key={lot.id} className={CARD_TR}>
                  <td className={CARD_FIRST}>
                    <Link href={`/admin/lots/${lot.id}`} className="text-charcoal hover:text-gold-deep">{lot.name}</Link>
                    <span className="block text-xs text-charcoal/65">{lotCode(lot.number)} · {ledgerDate(lot.acquiredAt)}{lot.receivedFromSale && " · received on a sale"}{lot.supplier && ` · from ${lot.supplier.name}`}{foreignNote(lot) && ` · ${foreignNote(lot)}`}</span>
                    {((stageLabel(lot.shipmentStage) && lot.shipmentStage !== "arrived") || owed > 0) && (
                      <span className="block text-xs text-amber-800">{[lot.shipmentStage !== "arrived" && stageLabel(lot.shipmentStage), owed > 0 && `${dealMoney(owed, currency)} to pay`].filter(Boolean).join(" · ")}</span>
                    )}
                  </td>
                  <td data-label="Left" className={`${CARD_TD} text-charcoal/75`}>{lot.stockItems.length === 0 ? "Nothing added" : formatQuantities(lot.stockItems.map((i) => ({ quantity: i.left, unit: i.unit })))}</td>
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
      <Pagination currentPage={page} totalPages={Math.max(1, Math.ceil(matches.length / PAGE_SIZE))} searchParams={sp} />
    </div>
  );
}
