import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { ExpenseForm, ExpenseList } from "@/components/admin/ledger/Expenses";
import { Panel } from "@/components/admin/ledger/Panel";
import { BarChart } from "@/components/admin/charts/BarChart";
import { getExpenseTypes } from "@/lib/trade";
import { costGroupOf, costGroupOrder } from "@/lib/cost-types-shared";
import { expenseRow, ledgerMoney, parsePeriod, periodPresets, todayInColombo } from "@/lib/trade-shared";
import { cn } from "@/lib/utils";

const SHOWN = 100;
// Expenses not tied to a sale, a lot or a making job, and not a tax payment.
const GENERAL = { saleId: null, lotId: null, isMaking: false, artisanId: null, taxPeriod: null } as const;

/**
 * The business's general expenses — rent, marketing, travel... — with what
 * every expense in the period came to, by cost group and type. Expenses on
 * a sale, a lot or a making job are added there, and counted here too.
 */
export default async function ExpensesPage({ searchParams }: PageProps<"/admin/expenses">) {
  const sp = await searchParams;
  const today = todayInColombo();
  const period = parsePeriod(sp, today);
  const range = { gte: period.fromDate, lte: period.toDate };

  const [types, all, general, generalCount] = await Promise.all([
    getExpenseTypes(),
    prisma.tradeExpense.findMany({ where: { spentAt: range }, select: { category: true, amount: true, currency: true, taxPeriod: true } }),
    prisma.tradeExpense.findMany({ where: { spentAt: range, ...GENERAL }, orderBy: [{ spentAt: "desc" }, { createdAt: "desc" }], take: SHOWN }),
    prisma.tradeExpense.count({ where: { spentAt: range, ...GENERAL } }),
  ]);

  // Totals: currency → group → type.
  const groupOf = costGroupOf(types);
  const order = costGroupOrder(types);
  const totals = new Map<string, Map<string, Map<string, number>>>();
  for (const e of all) {
    const group = groupOf(e);
    const byGroup = totals.get(e.currency) ?? new Map<string, Map<string, number>>();
    const byType = byGroup.get(group) ?? new Map<string, number>();
    byType.set(e.category, (byType.get(e.category) ?? 0) + e.amount);
    byGroup.set(group, byType);
    totals.set(e.currency, byGroup);
  }
  const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
  const href = (from: string, to: string) => `/admin/expenses?${new URLSearchParams({ from, to })}`;

  return (
    <div>
      <BackLink href="/admin/ledger" label="Back to Ledger" />
      <h1 className="font-serif text-3xl text-charcoal">Expenses</h1>
      <p className="mt-1 max-w-prose text-sm text-charcoal/65">
        Record the business&apos;s general costs here: rent, marketing, travel and so on. Costs of one sale or lot are added
        on that sale or lot, making costs under <Link href="/admin/making-costs" className="text-gold-deep underline">Making Costs</Link> and
        tax under <Link href="/admin/taxes" className="text-gold-deep underline">Tax Payments</Link>; all of them count in the totals below.
        The types come from <Link href="/admin/expense-types" className="text-gold-deep underline">Cost Types</Link>.
      </p>

      <Panel className="mt-6" title="Add an expense">
        <ExpenseForm types={types} today={today} />
      </Panel>

      <div className="mt-8 flex flex-wrap gap-2">
        {periodPresets(today).map((p) => (
          <Link
            key={p.label}
            href={href(p.from, p.to)}
            scroll={false}
            className={cn("rounded-full border px-3 py-1 text-xs", p.from === period.from && p.to === period.to ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/75")}
          >
            {p.label}
          </Link>
        ))}
      </div>

      <Panel className="mt-4" title="What it all came to" hint={`Every expense from ${period.from} to ${period.to}, by group and type.`}>
        {totals.size === 0 ? (
          <p className="text-sm text-charcoal/60">No expenses in this period.</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {[...totals].map(([currency, byGroup]) => (
              <div key={currency}>
                <p className="flex items-baseline justify-between border-b border-border-subtle pb-2 font-serif text-lg text-charcoal">
                  <span>{currency === "USD" ? "In dollars" : "In rupees"}</span>
                  <span>{ledgerMoney([...byGroup.values()].reduce((n, m) => n + sum(m), 0), currency)}</span>
                </p>
                {/* One bar per group, largest first; the list below breaks each into its types. */}
                <div className="mt-4">
                  <BarChart
                    wide
                    longLabels
                    data={[...byGroup].map(([group, byType]) => ({ label: group, value: Math.round(sum(byType) * 100) / 100 })).sort((a, b) => b.value - a.value)}
                    valueLabel={(v) => ledgerMoney(v, currency)}
                  />
                </div>
                <dl className="mt-5 space-y-4 border-t border-border-subtle pt-4 text-sm">
                  {[...byGroup].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b)).map(([group, byType]) => (
                    <div key={group}>
                      <dt className="flex justify-between font-medium text-charcoal">
                        <span>{group}</span>
                        <span className="tabular-nums">{ledgerMoney(sum(byType), currency)}</span>
                      </dt>
                      {[...byType].sort((a, b) => b[1] - a[1]).map(([type, amount]) => (
                        <dd key={type} className="mt-1 flex justify-between pl-4 text-charcoal/70">
                          <span>{type}</span>
                          <span className="tabular-nums">{ledgerMoney(amount, currency)}</span>
                        </dd>
                      ))}
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel className="mt-6" title="General expenses" hint={generalCount > SHOWN ? `The latest ${SHOWN} of ${generalCount} in this period.` : "In this period. Not including those on a sale, lot or making job, or tax."}>
        <ExpenseList types={types} empty="No general expenses in this period." expenses={general.map((e) => expenseRow(e, "General"))} />
      </Panel>
    </div>
  );
}
