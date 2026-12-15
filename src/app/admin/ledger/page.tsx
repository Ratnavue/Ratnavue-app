import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { BarChart } from "@/components/admin/charts/BarChart";
import { MonthlyMoneyChart } from "@/components/admin/charts/MonthlyMoneyChart";
import { ExpenseForm, ExpenseList } from "@/components/admin/ledger/Expenses";
import { CostRecovered, Panel, Stat } from "@/components/admin/ledger/Panel";
import { SALE_ROW, SalesTable } from "@/components/admin/ledger/SalesTable";
import { Button, LinkButton } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { getStockBook } from "@/lib/stock";
import { formatQuantities, type StockUnit } from "@/lib/stock-shared";
import { getExpenseTypes, getLedgerEntries } from "@/lib/trade";
import { getUnpaidLots, getUnpaidSales, toMoney } from "@/lib/trade-payments";
import { moneyByCurrency } from "@/lib/payments-shared";
import { asCurrency, expenseRow, expensesByType, ledgerMoney, lotCode, monthlyTotals, parsePeriod, periodPresets, saleCode, sumEntries, todayInColombo, type LedgerEntry } from "@/lib/trade-shared";
import { cn } from "@/lib/utils";
import { costGroupOf, costGroupOrder, expenseTotalsByGroup, type CostTypeGroup } from "@/lib/cost-types-shared";

const PAGE_SIZE = 20;

/** "Making · J-000012, J-000013 · paid to Nimal", or null for a general expense. */
function makingOwner(e: { isMaking: boolean; artisan: { name: string } | null; jewelryLinks: { jewelry: { itemNumber: string } }[] }): string | null {
  if (!e.isMaking && !e.artisan && e.jewelryLinks.length === 0) return null;
  const pieces = e.jewelryLinks.length > 3 ? `${e.jewelryLinks.length} pieces` : e.jewelryLinks.map((l) => l.jewelry.itemNumber).join(", ");
  return ["Making", pieces || "not linked yet", e.artisan && `paid to ${e.artisan.name}`].filter(Boolean).join(" · ");
}
const EXPENSES_SHOWN = 50;
const KIND_FILTERS = [["All", undefined], ["Commission", "COMMISSION"], ["Own goods", "DIRECT"]] as const;
const CURRENCY_NAMES = { LKR: "Rupees", USD: "Dollars" } as const;

export default async function LedgerPage({ searchParams }: PageProps<"/admin/ledger">) {
  const sp = await searchParams;
  const today = todayInColombo();
  const period = parsePeriod(sp, today);
  const range = { gte: period.fromDate, lte: period.toDate };
  // Only filters the list of private sales, not the figures above it.
  const kind = KIND_FILTERS.find(([, value]) => value && value === sp.kind)?.[1];
  const salesWhere = { soldAt: range, ...(kind ? { kind } : {}) };
  const href = (from: string, to: string, k: string | undefined) => `/admin/ledger?${new URLSearchParams({ from, to, ...(k ? { kind: k } : {}) })}`;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);

  const [{ entries, uncosted, unrated }, sales, saleCount, stonesReceived, expenses, expenseCount, book, expenseTypes, unpaidSales, unpaidLots] = await Promise.all([
    getLedgerEntries(period.fromDate, period.toDate),
    prisma.tradeSale.findMany({ where: salesWhere, orderBy: [{ soldAt: "desc" }, { number: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: SALE_ROW }),
    prisma.tradeSale.count({ where: salesWhere }),
    prisma.stockLot.findMany({ where: { acquiredAt: range, receivedFromSaleId: { not: null } }, select: { amount: true, currency: true, stockItems: { select: { quantity: true, unit: true } } } }),
    prisma.tradeExpense.findMany({
      where: { spentAt: range },
      orderBy: [{ spentAt: "desc" }, { createdAt: "desc" }],
      take: EXPENSES_SHOWN,
      include: { sale: { select: { number: true } }, lot: { select: { number: true } }, artisan: { select: { name: true } }, jewelryLinks: { select: { jewelry: { select: { itemNumber: true } } } } },
    }),
    prisma.tradeExpense.count({ where: { spentAt: range } }),
    getStockBook(),
    getExpenseTypes(),
    getUnpaidSales(),
    getUnpaidLots(),
  ]);

  // Currencies are never added together: each gets its own section. Rupees
  // always show, so an empty period still looks like a page.
  const currencies = (["LKR", "USD"] as const).filter((c) => c === "LKR" || [...entries, ...stonesReceived].some((e) => asCurrency(e.currency) === c));
  const topLots = book.lots
    .map((lot) => ({ lot, result: lot.result }))
    .filter(({ result }) => result.earned > 0 || result.otherEarned)
    // Profits in different currencies can't be ranked against each other.
    .sort((a, b) => a.lot.currency.localeCompare(b.lot.currency) || b.result.profit - a.result.profit)
    .slice(0, 8);

  return (
    <div>
      <BackLink href="/admin" label="Back to Dashboard" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">Performance &amp; Ledger</h1>
          <p className="mt-1 text-sm text-charcoal/65">Store and private sales, stock and expenses together. Only admins see this.</p>
        </div>
        <LinkButton href="/admin/ledger/new" variant="gold" size="sm">Record a sale</LinkButton>
      </div>

      <div className="mt-5 flex flex-wrap items-end gap-x-5 gap-y-3">
        <div className="flex flex-wrap gap-2">
          {periodPresets(today).map((p) => (
            <Link
              key={p.label}
              href={href(p.from, p.to, kind)}
              className={cn("rounded-full border px-3 py-1 text-xs", p.from === period.from && p.to === period.to ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/75")}
            >
              {p.label}
            </Link>
          ))}
        </div>
        <form className="flex flex-wrap items-end gap-2">
          {kind && <input type="hidden" name="kind" value={kind} />}
          <div>
            <Label htmlFor="from">From</Label>
            <Input key={period.from} id="from" name="from" type="date" defaultValue={period.from} />
          </div>
          <div>
            <Label htmlFor="to">To</Label>
            <Input key={period.to} id="to" name="to" type="date" defaultValue={period.to} />
          </div>
          <Button type="submit" size="sm" variant="outline">Show</Button>
        </form>
      </div>

      {(unpaidSales.length > 0 || unpaidLots.length > 0) && (
        <p className="mt-5 text-sm text-charcoal/75">
          Sales and lots count in full below, paid or not. Right now you&apos;re owed {moneyByCurrency(toMoney(unpaidSales.filter((r) => r.balance.owed > 0)))} and you owe {moneyByCurrency([...toMoney(unpaidLots.filter((r) => r.balance.owed > 0)), ...toMoney(unpaidSales.filter((r) => r.balance.owed < 0)).map((m) => ({ ...m, amount: -m.amount }))])}. <Link href="/admin/owed" className="text-gold-deep underline">See who</Link>
        </p>
      )}

      {currencies.map((currency) => (
        <CurrencySection
          key={currency}
          currency={currency}
          showName={currencies.length > 1}
          entries={entries.filter((e) => asCurrency(e.currency) === currency)}
          stones={stonesReceived.filter((s) => asCurrency(s.currency) === currency)}
          from={period.fromDate}
          to={period.toDate}
          expenseTypes={expenseTypes}
        />
      ))}
      {uncosted > 0 && (
        <p className="mt-4 text-xs text-charcoal/65">
          Store items sold in this period without a cost price or a lot: {uncosted}. Their full price counts as profit until you add a cost on the listing.
        </p>
      )}

      {unrated.length > 0 && (
        <p className="mt-4 text-xs text-charcoal/65">
          Counted in dollars until you add that day&apos;s exchange rate:{" "}
          {unrated.map((o, i) => <span key={o.id}>{i > 0 && ", "}<Link href={`/admin/orders/${o.id}`} className="text-gold-deep underline">{o.orderNumber}</Link></span>)}
        </p>
      )}

      <Panel className="mt-6" title="How lots performed" hint="All time, best first." action={<LinkButton href="/admin/lots" variant="outline" size="sm">All lots</LinkButton>}>
        {topLots.length === 0 ? (
          <p className="text-sm text-charcoal/65">Nothing sold from a lot yet.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {topLots.map(({ lot, result }) => (
              <li key={lot.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                <Link href={`/admin/lots/${lot.id}`} className="min-w-0 flex-1 basis-48 text-charcoal hover:text-gold-deep">
                  {lot.name} <span className="text-xs text-charcoal/65">{lotCode(lot.number)}</span>
                </Link>
                <CostRecovered cost={result.cost} earned={result.earned} />
                <span className={cn("w-32 text-right tabular-nums", result.profit < 0 ? "text-red-700" : "text-charcoal")}>{ledgerMoney(result.profit, lot.currency)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel className="mt-6" title="Private sales" hint="Direct and commission sales in this period. Customers never see these.">
        <div className="mb-3 flex flex-wrap gap-2">
          {KIND_FILTERS.map(([label, value]) => (
            <Link
              key={label}
              href={href(period.from, period.to, value)}
              scroll={false}
              aria-current={kind === value ? "true" : undefined}
              className={cn("rounded-full border px-3 py-1 text-xs", kind === value ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/75")}
            >
              {label}
            </Link>
          ))}
        </div>
        <SalesTable sales={sales} empty={kind === "COMMISSION" ? "No commission sales in this period." : kind === "DIRECT" ? "No sales of your own goods in this period." : "No private sales in this period."} />
        <Pagination currentPage={page} totalPages={Math.max(1, Math.ceil(saleCount / PAGE_SIZE))} searchParams={sp} />
      </Panel>

      <div id="add-expense" className="scroll-mt-20" />
      <Panel className="mt-6" title="Add a general expense" hint="Marketing, rent and anything else that isn't for one sale or lot. Tax and making costs (CAD design, casting...) have their own pages." action={<span className="flex gap-3"><Link href="/admin/making-costs" className="text-xs text-gold-deep underline">Making costs</Link><Link href="/admin/expenses" className="text-xs text-gold-deep underline">Expenses page</Link><Link href="/admin/expense-types" className="text-xs text-gold-deep underline">Edit cost types</Link></span>}>
        <ExpenseForm types={expenseTypes} today={today} />
      </Panel>

      <Panel className="mt-6" title="All expenses" hint={expenseCount > EXPENSES_SHOWN ? `The latest ${EXPENSES_SHOWN} of ${expenseCount} in this period.` : "In this period, including those on sales and lots."}>
        <ExpenseList
          types={expenseTypes}
          empty="No expenses in this period."
          expenses={expenses.map((e) => expenseRow(e, e.sale ? saleCode(e.sale.number) : e.lot ? lotCode(e.lot.number) : e.taxPeriod ? "Tax" : makingOwner(e) ?? "General"))}
        />
      </Panel>
    </div>
  );
}

function CurrencySection({ currency, showName, entries, stones, from, to, expenseTypes }: {
  currency: "LKR" | "USD";
  showName: boolean;
  entries: LedgerEntry[];
  stones: { amount: number; stockItems: { quantity: number; unit: StockUnit }[] }[];
  from: Date;
  to: Date;
  expenseTypes: CostTypeGroup[];
}) {
  const totals = sumEntries(entries);
  const months = monthlyTotals(entries, from, to);
  const money = (v: number) => ledgerMoney(v, currency);
  const received = stones.flatMap((s) => s.stockItems);
  const stoneValue = stones.reduce((n, s) => n + s.amount, 0);
  const sources = [
    { label: "Online store", value: totals.store },
    { label: "Own goods", value: totals.direct },
    { label: "Commission", value: totals.commission },
  ].filter((s) => s.value > 0);
  // Expenses by cost group (Admin → Cost Types), beside the stock bought.
  const expenseEntries = entries.filter((e) => e.kind === "expense");
  const expenseGroups = expenseTotalsByGroup(
    expenseEntries.map((e) => ({ category: e.label ?? "Other", taxPeriod: e.tax ? "tax" : null, amount: e.amount, currency })),
    expenseTypes,
  );
  const costs = [
    { label: "Lots bought", value: totals.stock },
    { label: "Cost of goods", value: totals.goods },
    ...expenseGroups.map((g) => ({ label: g.group, value: g.amounts.reduce((n, a) => n + a.amount, 0) })),
  ].filter((s) => s.value > 0);
  const groupOf = costGroupOf(expenseTypes);
  const byType = expensesByType(expenseEntries).map((t) => ({ ...t, group: groupOf({ category: t.label, taxPeriod: expenseEntries.some((e) => e.label === t.label && e.tax) ? "tax" : null }) }));
  const groupOrder = costGroupOrder(expenseTypes);
  byType.sort((a, b) => groupOrder.indexOf(a.group) - groupOrder.indexOf(b.group) || b.value - a.value);

  return (
    <section className="mt-6" aria-label={CURRENCY_NAMES[currency]}>
      {showName && <h2 className="mb-3 font-serif text-2xl text-charcoal">{CURRENCY_NAMES[currency]}</h2>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Net result" value={money(totals.net)} hint="Money in less money out" loss={totals.net < 0} />
        <Stat label="Money in" value={money(totals.moneyIn)} hint="Sales, after discounts" />
        <Stat label="Money out" value={money(totals.moneyOut)} hint={`Stock ${money(totals.stock + totals.goods)} · expenses ${money(totals.expense)}`} />
        <Stat
          label="Stones received"
          value={received.length > 0 ? formatQuantities(received) : stones.length > 0 ? `${stones.length} lots` : "None"}
          hint={stoneValue > 0 ? `Valued at ${money(stoneValue)}, not in the net result` : "Not in the net result"}
        />
      </div>

      <Panel className="mt-4" title="Month by month">
        <MonthlyMoneyChart months={months} currency={currency} />
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-xs text-gold-deep underline">Show as a table</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="border-b border-border-subtle text-right text-xs uppercase tracking-wide text-charcoal/65">
                  <th className="py-2 pr-4 text-left">Month</th>
                  <th className="px-4 py-2">In</th>
                  <th className="px-4 py-2">Out</th>
                  <th className="py-2 pl-4">Net</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.month} className="whitespace-nowrap border-b border-border-subtle text-right text-charcoal last:border-0">
                    <td className="py-2 pr-4 text-left">{m.label}</td>
                    <td className="px-4 py-2">{money(m.moneyIn)}</td>
                    <td className="px-4 py-2">{money(m.moneyOut)}</td>
                    <td className={cn("py-2 pl-4", m.net < 0 && "text-red-700")}>{money(m.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Panel>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Where money came from"><BarChart wide data={sources} valueLabel={money} /></Panel>
        <Panel title="Where money went" hint="Expenses are shown by cost group.">
          <BarChart wide longLabels data={costs} valueLabel={money} />
          {byType.length > 0 && (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-xs text-gold-deep underline">Show expenses by type</summary>
              <table className="mt-3 w-full text-sm tabular-nums">
                <tbody className="divide-y divide-border-subtle">
                  {byType.map((t, i) => (
                    <tr key={t.label}>
                      <td className="py-1.5 pr-4 text-xs text-charcoal/55">{i === 0 || byType[i - 1].group !== t.group ? t.group : ""}</td>
                      <td className="py-1.5 pr-4 text-charcoal">{t.label}</td>
                      <td className="py-1.5 text-right text-charcoal">{money(t.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}
        </Panel>
      </div>
    </section>
  );
}
