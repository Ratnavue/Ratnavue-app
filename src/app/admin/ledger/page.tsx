import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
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

type Translate = Awaited<ReturnType<typeof getTranslations>>;

/** "Making · J-000012, J-000013 · paid to Nimal", or null for a general expense. */
function makingOwner(e: { isMaking: boolean; artisan: { name: string } | null; jewelryLinks: { jewelry: { itemNumber: string } }[] }, t: Translate): string | null {
  if (!e.isMaking && !e.artisan && e.jewelryLinks.length === 0) return null;
  const pieces = e.jewelryLinks.length > 3 ? t("pieces", { count: e.jewelryLinks.length }) : e.jewelryLinks.map((l) => l.jewelry.itemNumber).join(", ");
  return [t("making"), pieces || t("notLinked"), e.artisan && t("paidTo", { name: e.artisan.name })].filter(Boolean).join(" · ");
}
const EXPENSES_SHOWN = 50;
const KIND_FILTERS = [["all", undefined], ["COMMISSION", "COMMISSION"], ["DIRECT", "DIRECT"]] as const;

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
  const [t, tc, tCommon, locale] = await Promise.all([getTranslations("admin.ledger.overview"), getTranslations("admin.ledger.common"), getTranslations("admin.common"), getLocale()]);
  const kindLabel = (key: (typeof KIND_FILTERS)[number][0]) => (key === "all" ? tc("all") : tc(`kind.${key}`));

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
      <BackLink href="/admin" label={tCommon("backToDashboard")} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
          <p className="mt-1 text-sm text-charcoal/65">{t("intro")}</p>
        </div>
        <LinkButton href="/admin/ledger/new" variant="gold" size="sm">{t("recordSale")}</LinkButton>
      </div>

      <div className="mt-5 flex flex-wrap items-end gap-x-5 gap-y-3">
        <div className="flex flex-wrap gap-2">
          {periodPresets(today).map((p) => (
            <Link
              key={p.key}
              href={href(p.from, p.to, kind)}
              className={cn("rounded-full border px-3 py-1 text-xs", p.from === period.from && p.to === period.to ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/75")}
            >
              {tc(`period.${p.key}`)}
            </Link>
          ))}
        </div>
        <form className="flex flex-wrap items-end gap-2">
          {kind && <input type="hidden" name="kind" value={kind} />}
          <div>
            <Label htmlFor="from">{tc("from")}</Label>
            <Input key={period.from} id="from" name="from" type="date" defaultValue={period.from} />
          </div>
          <div>
            <Label htmlFor="to">{tc("to")}</Label>
            <Input key={period.to} id="to" name="to" type="date" defaultValue={period.to} />
          </div>
          <Button type="submit" size="sm" variant="outline">{tc("show")}</Button>
        </form>
      </div>

      {(unpaidSales.length > 0 || unpaidLots.length > 0) && (
        <p className="mt-5 text-sm text-charcoal/75">
          {t.rich("owedNote", {
            owed: moneyByCurrency(toMoney(unpaidSales.filter((r) => r.balance.owed > 0))),
            owe: moneyByCurrency([...toMoney(unpaidLots.filter((r) => r.balance.owed > 0)), ...toMoney(unpaidSales.filter((r) => r.balance.owed < 0)).map((m) => ({ ...m, amount: -m.amount }))]),
            link: (chunks) => <Link href="/admin/owed" className="text-gold-deep underline">{chunks}</Link>,
          })}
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
          locale={locale}
          t={t}
          tc={tc}
        />
      ))}
      {uncosted > 0 && (
        <p className="mt-4 text-xs text-charcoal/65">
          {t("uncosted", { count: uncosted })}
        </p>
      )}

      {unrated.length > 0 && (
        <p className="mt-4 text-xs text-charcoal/65">
          {t("unrated")}{" "}
          {unrated.map((o, i) => <span key={o.id}>{i > 0 && ", "}<Link href={`/admin/orders/${o.id}`} className="text-gold-deep underline">{o.orderNumber}</Link></span>)}
        </p>
      )}

      <Panel className="mt-6" title={t("lotsTitle")} hint={t("lotsHint")} action={<LinkButton href="/admin/lots" variant="outline" size="sm">{t("allLots")}</LinkButton>}>
        {topLots.length === 0 ? (
          <p className="text-sm text-charcoal/65">{t("noLots")}</p>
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

      <Panel className="mt-6" title={t("salesTitle")} hint={t("salesHint")}>
        <div className="mb-3 flex flex-wrap gap-2">
          {KIND_FILTERS.map(([key, value]) => (
            <Link
              key={key}
              href={href(period.from, period.to, value)}
              scroll={false}
              aria-current={kind === value ? "true" : undefined}
              className={cn("rounded-full border px-3 py-1 text-xs", kind === value ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/75")}
            >
              {kindLabel(key)}
            </Link>
          ))}
        </div>
        <SalesTable sales={sales} empty={kind === "COMMISSION" ? t("noCommission") : kind === "DIRECT" ? t("noDirect") : t("noSales")} />
        <Pagination currentPage={page} totalPages={Math.max(1, Math.ceil(saleCount / PAGE_SIZE))} searchParams={sp} />
      </Panel>

      <div id="add-expense" className="scroll-mt-20" />
      <Panel className="mt-6" title={t("addExpense")} hint={t("addExpenseHint")} action={<span className="flex gap-3"><Link href="/admin/making-costs" className="text-xs text-gold-deep underline">{t("makingCosts")}</Link><Link href="/admin/expenses" className="text-xs text-gold-deep underline">{t("expensesPage")}</Link><Link href="/admin/expense-types" className="text-xs text-gold-deep underline">{t("editTypes")}</Link></span>}>
        <ExpenseForm types={expenseTypes} today={today} />
      </Panel>

      <Panel className="mt-6" title={t("allExpenses")} hint={expenseCount > EXPENSES_SHOWN ? t("latestExpenses", { shown: EXPENSES_SHOWN, total: expenseCount }) : t("expensesHint")}>
        <ExpenseList
          types={expenseTypes}
          empty={t("noExpenses")}
          expenses={expenses.map((e) => expenseRow(e, e.sale ? saleCode(e.sale.number) : e.lot ? lotCode(e.lot.number) : e.taxPeriod ? t("tax") : makingOwner(e, t) ?? t("general")))}
        />
      </Panel>
    </div>
  );
}

function CurrencySection({ currency, showName, entries, stones, from, to, expenseTypes, locale, t, tc }: {
  currency: "LKR" | "USD";
  showName: boolean;
  entries: LedgerEntry[];
  stones: { amount: number; stockItems: { quantity: number; unit: StockUnit }[] }[];
  from: Date;
  to: Date;
  expenseTypes: CostTypeGroup[];
  locale: string;
  t: Translate;
  tc: Translate;
}) {
  const totals = sumEntries(entries);
  const months = monthlyTotals(entries, from, to, locale);
  const money = (v: number) => ledgerMoney(v, currency);
  const received = stones.flatMap((s) => s.stockItems);
  const stoneValue = stones.reduce((n, s) => n + s.amount, 0);
  const sources = [
    { label: t("onlineStore"), value: totals.store },
    { label: tc("kind.DIRECT"), value: totals.direct },
    { label: tc("kind.COMMISSION"), value: totals.commission },
  ].filter((s) => s.value > 0);
  // Expenses by cost group (Admin → Cost Types), beside the stock bought.
  const expenseEntries = entries.filter((e) => e.kind === "expense");
  const expenseGroups = expenseTotalsByGroup(
    expenseEntries.map((e) => ({ category: e.label ?? "Other", taxPeriod: e.tax ? "tax" : null, amount: e.amount, currency })),
    expenseTypes,
  );
  const costs = [
    { label: t("lotsBought"), value: totals.stock },
    { label: t("costOfGoods"), value: totals.goods },
    ...expenseGroups.map((g) => ({ label: g.group, value: g.amounts.reduce((n, a) => n + a.amount, 0) })),
  ].filter((s) => s.value > 0);
  const groupOf = costGroupOf(expenseTypes);
  const byType = expensesByType(expenseEntries).map((t) => ({ ...t, group: groupOf({ category: t.label, taxPeriod: expenseEntries.some((e) => e.label === t.label && e.tax) ? "tax" : null }) }));
  const groupOrder = costGroupOrder(expenseTypes);
  byType.sort((a, b) => groupOrder.indexOf(a.group) - groupOrder.indexOf(b.group) || b.value - a.value);

  return (
    <section className="mt-6" aria-label={tc(`currencyName.${currency}`)}>
      {showName && <h2 className="mb-3 font-serif text-2xl text-charcoal">{tc(`currencyName.${currency}`)}</h2>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("net")} value={money(totals.net)} hint={t("netHint")} loss={totals.net < 0} />
        <Stat label={t("moneyIn")} value={money(totals.moneyIn)} hint={t("moneyInHint")} />
        <Stat label={t("moneyOut")} value={money(totals.moneyOut)} hint={t("moneyOutHint", { stock: money(totals.stock + totals.goods), expenses: money(totals.expense) })} />
        <Stat
          label={t("stonesReceived")}
          value={received.length > 0 ? formatQuantities(received) : stones.length > 0 ? t("lotCount", { count: stones.length }) : tc("none")}
          hint={stoneValue > 0 ? t("valuedAt", { value: money(stoneValue) }) : t("notInNet")}
        />
      </div>

      <Panel className="mt-4" title={t("monthByMonth")}>
        <MonthlyMoneyChart months={months} currency={currency} />
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-xs text-gold-deep underline">{t("showTable")}</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="border-b border-border-subtle text-right text-xs uppercase tracking-wide text-charcoal/65">
                  <th className="py-2 pr-4 text-left">{t("month")}</th>
                  <th className="px-4 py-2">{t("in")}</th>
                  <th className="px-4 py-2">{t("out")}</th>
                  <th className="py-2 pl-4">{t("netShort")}</th>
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
        <Panel title={t("cameFrom")}><BarChart wide data={sources} valueLabel={money} /></Panel>
        <Panel title={t("went")} hint={t("wentHint")}>
          <BarChart wide longLabels data={costs} valueLabel={money} />
          {byType.length > 0 && (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-xs text-gold-deep underline">{t("byType")}</summary>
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
