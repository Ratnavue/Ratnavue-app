import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { DeleteSale } from "@/components/admin/ledger/DeleteEntries";
import { ExpenseForm, ExpenseList } from "@/components/admin/ledger/Expenses";
import { LotDialog } from "@/components/admin/ledger/LotForms";
import { Panel, Stat } from "@/components/admin/ledger/Panel";
import { SaleForm } from "@/components/admin/ledger/SaleForm";
import { PaymentsPanel } from "@/components/admin/ledger/PaymentsPanel";
import { ReturnDialog, UndoReturn } from "@/components/admin/ledger/Returns";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { creditNoteCode, dealBalance, dealMoney, type ReturnedStone } from "@/lib/payments-shared";
import { getStockBook, stockChoices } from "@/lib/stock";
import { formatQuantities, formatQuantity } from "@/lib/stock-shared";
import { getCustomerOptions, getExpenseTypes, getLatestRates } from "@/lib/trade";
import { expenseRow, foreignNote, ledgerDate, ledgerMoney, lotCode, saleCode, saleResult, toDateInput, todayInColombo } from "@/lib/trade-shared";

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
        payments: { orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }] },
        returns: { orderBy: { number: "desc" } },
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
  const today = todayInColombo();
  const balance = dealBalance(sale);
  const worth = balance.total - balance.returned;
  const held = sale.stockUses.map((u) => ({ itemId: u.itemId, name: u.item.name, unit: u.item.unit, quantity: u.quantity }));
  const costLeft = sale.costAmount - sale.returnedCost;
  const [t, tc, locale] = await Promise.all([getTranslations("admin.ledger.sale"), getTranslations("admin.ledger.common"), getLocale()]);

  return (
    <div className="max-w-4xl">
      <BackLink href="/admin/ledger" label={t("back")} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="font-serif text-3xl text-charcoal [overflow-wrap:anywhere]">{sale.description}</h1>
          <Badge className="border-gold/40 bg-gold/15 text-charcoal">{tc(`kind.${sale.kind}`)}</Badge>
        </div>
        <LinkButton href={`/admin/ledger/${sale.id}/receipt`} variant="outline" size="sm">{balance.owed > 0 ? t("printInvoice") : t("printReceipt")}</LinkButton>
      </div>
      <p className="mt-2 text-sm text-charcoal/75">
        {saleCode(sale.number)} · {ledgerDate(sale.soldAt, locale)}
        {sale.quantity && ` · ${t("pieces", { count: sale.quantity })}`}
        {sale.customer && <> · <Link href={`/admin/customers/manual/${sale.customer.id}`} className="text-gold-deep underline">{sale.customer.name}</Link></>}
        {sale.stockUses.map((u) => (
          <span key={u.id}> · {t.rich("fromLot", { what: `${formatQuantity(u.quantity, u.item.unit)} ${u.item.name}`, lot: lotCode(u.item.lot.number), link: (chunks) => <Link href={`/admin/lots/${u.item.lot.id}`} className="text-gold-deep underline">{chunks}</Link> })}</span>
        ))}
      </p>
      {sale.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/75">{sale.note}</p>}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={fromStock ? t("beforeLotCost") : t("profit")} value={money(result.profit)} hint={fromStock ? t("lotCarriesCost") : undefined} loss={result.profit < 0} />
        <Stat label={sale.kind === "COMMISSION" ? t("moneyEarned") : balance.owed > 0 ? t("price") : t("moneyReceived")} value={money(result.money)} hint={[foreignNote(sale), sale.returnedAmount > 0 && t("afterReturned", { amount: money(sale.returnedAmount) }), balance.owed > 0 && t("stillOwed", { amount: dealMoney(balance.owed, balance.currency) })].filter(Boolean).join(" · ") || undefined} />
        <Stat label={t("stonesReceived")} value={sale.receivedLots.length === 0 ? tc("none") : result.stones > 0 ? money(result.stones) : t("noAgreedValue")} hint={estimated > 0 ? t("estimatedNotProfit", { amount: money(estimated) }) : undefined} />
        <Stat label={t("costs")} value={money(result.cost + result.expenses)} hint={result.cost > 0 ? t("costsHint", { goods: money(result.cost), expenses: money(result.expenses) }) : t("expenses")} />
      </div>

      <PaymentsPanel kind="sale" deal={sale} today={today} />

      <Panel
        className="mt-6"
        title={t("returns")}
        hint={t("returnsHint")}
        action={(worth > 0.005 || held.length > 0) && <ReturnDialog key={[worth, balance.owed, held.length, sale.returns.length].join()} today={today} sale={{ id: sale.id, currency: balance.currency, worth: Math.round(worth * 100) / 100, owed: Math.max(0, balance.owed), cost: costLeft, stones: held }} />}
      >
        {sale.returns.length === 0 ? (
          <p className="text-sm text-charcoal/65">{t("noneDot")}</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {sale.returns.map((r) => {
              const stones = (r.stones as unknown as ReturnedStone[]).map((s) => t("backInStock", { what: `${formatQuantity(s.quantity, s.unit)} ${s.name}` }));
              return (
                <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 text-sm">
                  <span className="text-charcoal">{t("amountOff", { amount: dealMoney(r.amount, balance.currency) })}</span>
                  <span className="min-w-0 flex-1 basis-40 text-xs text-charcoal/65">{[creditNoteCode(r.number), ledgerDate(r.returnedOn, locale), ...stones, r.reason].filter(Boolean).join(" · ")}</span>
                  <Link href={`/admin/ledger/${sale.id}/credit-note/${r.id}`} className="text-xs text-gold-deep underline">{t("printCreditNote")}</Link>
                  <UndoReturn id={r.id} code={creditNoteCode(r.number)} />
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        className="mt-6"
        title={t("stonesReceived")}
        hint={t("stonesHint")}
        action={<LotDialog today={toDateInput(sale.soldAt)} saleId={sale.id} buttonLabel={t("addStones")} />}
      >
        <ul className="divide-y divide-border-subtle">
          {sale.receivedLots.map((l) => (
            <li key={l.id} className="flex flex-wrap items-baseline justify-between gap-3 py-2 text-sm text-charcoal">
              <Link href={`/admin/lots/${l.id}`} className="hover:text-gold-deep">{l.name} <span className="text-xs text-charcoal/65">{lotCode(l.number)}{l.stockItems.length > 0 && ` · ${formatQuantities(l.stockItems)}`}</span></Link>
              <span>
                {l.amount > 0 ? money(l.amount) : l.estimatedValue === null && <span className="text-charcoal/65">{t("noValue")}</span>}
                {l.estimatedValue !== null && <span className="text-charcoal/65">{l.amount > 0 && " · "}{t("estimated", { amount: money(l.estimatedValue) })}</span>}
              </span>
            </li>
          ))}
          {sale.receivedLots.length === 0 && <li className="text-sm text-charcoal/65">{t("noneDot")}</li>}
        </ul>
      </Panel>

      <Panel className="mt-6" title={t("expensesTitle")}>
        <ExpenseForm types={expenseTypes} today={today} saleId={sale.id} />
        <div className="mt-5">
          <ExpenseList expenses={sale.expenses.map((e) => expenseRow(e))} types={expenseTypes} />
        </div>
      </Panel>

      <details className="mt-6">
        <summary className="cursor-pointer font-serif text-xl text-charcoal">{t("edit")}</summary>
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
            today={today}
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
