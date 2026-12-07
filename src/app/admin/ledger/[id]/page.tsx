import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { DeleteSale } from "@/components/admin/ledger/DeleteEntries";
import { ExpenseForm, ExpenseList } from "@/components/admin/ledger/Expenses";
import { LotDialog } from "@/components/admin/ledger/LotForms";
import { Panel, Stat } from "@/components/admin/ledger/Panel";
import { SaleForm } from "@/components/admin/ledger/SaleForm";
import { Badge } from "@/components/ui/Badge";
import { getStockBook, stockChoices } from "@/lib/stock";
import { formatQuantities, formatQuantity } from "@/lib/stock-shared";
import { getCustomerOptions, getExpenseTypes, getLatestRates } from "@/lib/trade";
import { SALE_KIND_LABELS, foreignNote, ledgerDate, ledgerMoney, lotCode, saleCode, saleResult, toDateInput, todayInColombo } from "@/lib/trade-shared";

export default async function SalePage({ params }: PageProps<"/admin/ledger/[id]">) {
  const { id } = await params;
  const [sale, customers, book, expenseTypes, latestRates] = await Promise.all([
    prisma.tradeSale.findUnique({
      where: { id },
      include: {
        customer: true,
        stockUses: { orderBy: { createdAt: "asc" }, include: { item: { include: { lot: { select: { id: true, number: true } } } } } },
        receivedLots: { orderBy: { number: "asc" }, include: { stockItems: true } },
        expenses: { orderBy: { spentAt: "desc" } },
      },
    }),
    getCustomerOptions(),
    getStockBook(),
    getExpenseTypes(),
    getLatestRates(),
  ]);
  if (!sale) notFound();
  const result = saleResult(sale);
  const fromStock = sale.stockUses.length > 0;
  const { stock, sources } = stockChoices(book, { saleId: sale.id });
  const estimated = sale.receivedLots.reduce((sum, l) => sum + (l.estimatedValue ?? 0), 0);
  const money = (v: number) => ledgerMoney(v, sale.currency);

  return (
    <div className="max-w-4xl">
      <BackLink href="/admin/ledger" label="Back to Ledger" />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-serif text-3xl text-charcoal [overflow-wrap:anywhere]">{sale.description}</h1>
        <Badge className="border-gold/40 bg-gold/15 text-charcoal">{SALE_KIND_LABELS[sale.kind]}</Badge>
      </div>
      <p className="mt-2 text-sm text-charcoal/75">
        {saleCode(sale.number)} · {ledgerDate(sale.soldAt)}
        {sale.quantity && ` · ${sale.quantity} pcs`}
        {sale.customer && <> · <Link href={`/admin/customers/manual/${sale.customer.id}`} className="text-gold-deep underline">{sale.customer.name}</Link></>}
        {sale.stockUses.map((u) => (
          <span key={u.id}> · {formatQuantity(u.quantity, u.item.unit)} {u.item.name} from <Link href={`/admin/lots/${u.item.lot.id}`} className="text-gold-deep underline">{lotCode(u.item.lot.number)}</Link></span>
        ))}
      </p>
      {sale.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/75">{sale.note}</p>}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={fromStock ? "Before lot cost" : "Profit"} value={money(result.profit)} hint={fromStock ? "The lot carries the stones' cost" : undefined} loss={result.profit < 0} />
        <Stat label={sale.kind === "COMMISSION" ? "Money earned" : "Money received"} value={money(sale.amount)} hint={foreignNote(sale) ?? undefined} />
        <Stat label="Stones received" value={sale.receivedLots.length === 0 ? "None" : result.stones > 0 ? money(result.stones) : "No agreed value"} hint={estimated > 0 ? `Estimated ${money(estimated)}, not in profit` : undefined} />
        <Stat label="Costs" value={money(sale.costAmount + result.expenses)} hint={sale.costAmount > 0 ? `Goods ${money(sale.costAmount)} · expenses ${money(result.expenses)}` : "Expenses"} />
      </div>

      <Panel
        className="mt-6"
        title="Stones received"
        hint="Each is a lot: open it to list the stones or see what they bring in."
        action={<LotDialog today={toDateInput(sale.soldAt)} saleId={sale.id} buttonLabel="Add stones" />}
      >
        <ul className="divide-y divide-border-subtle">
          {sale.receivedLots.map((l) => (
            <li key={l.id} className="flex flex-wrap items-baseline justify-between gap-3 py-2 text-sm text-charcoal">
              <Link href={`/admin/lots/${l.id}`} className="hover:text-gold-deep">{l.name} <span className="text-xs text-charcoal/65">{lotCode(l.number)}{l.stockItems.length > 0 && ` · ${formatQuantities(l.stockItems)}`}</span></Link>
              <span>
                {l.amount > 0 ? money(l.amount) : l.estimatedValue === null && <span className="text-charcoal/65">No value set</span>}
                {l.estimatedValue !== null && <span className="text-charcoal/65">{l.amount > 0 && " · "}estimated {money(l.estimatedValue)}</span>}
              </span>
            </li>
          ))}
          {sale.receivedLots.length === 0 && <li className="text-sm text-charcoal/65">None.</li>}
        </ul>
      </Panel>

      <Panel className="mt-6" title="Expenses on this sale">
        <ExpenseForm types={expenseTypes} today={todayInColombo()} saleId={sale.id} />
        <div className="mt-5">
          <ExpenseList expenses={sale.expenses.map((e) => ({ id: e.id, category: e.category, amount: e.amount, currency: e.currency, date: ledgerDate(e.spentAt), note: e.note }))} />
        </div>
      </Panel>

      <details className="mt-6">
        <summary className="cursor-pointer font-serif text-xl text-charcoal">Edit this sale</summary>
        <div className="mt-4">
          <SaleForm
            key={sale.updatedAt.getTime()}
            customers={customers}
            // Stones received on this sale can't also be what was sold.
            stock={stock.filter((s) => !sale.receivedLots.some((r) => r.id === s.lotId))}
            lkrPerUsd={book.lkrPerUsd}
            latestRates={latestRates}
            sources={sources}
            expenseTypes={expenseTypes}
            today={todayInColombo()}
            initial={{
              id: sale.id,
              kind: sale.kind,
              soldAt: toDateInput(sale.soldAt),
              description: sale.description,
              note: sale.note,
              customerId: sale.customerId,
              amount: sale.foreignAmount ?? sale.amount,
              currency: sale.foreignCurrency ?? sale.currency,
              exchangeRate: sale.exchangeRate,
              costAmount: sale.costAmount,
              quantity: sale.quantity,
            }}
          />
        </div>
      </details>
      <div className="mt-6"><DeleteSale id={sale.id} code={saleCode(sale.number)} /></div>
    </div>
  );
}
