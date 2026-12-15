import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { ExpenseForm, ExpenseList } from "@/components/admin/ledger/Expenses";
import { Panel } from "@/components/admin/ledger/Panel";
import { moneyByCurrency } from "@/lib/payments-shared";
import { expenseRow, todayInColombo } from "@/lib/trade-shared";

// Tax payments pick from their own list, not the cost types.
const TAXES = [{ group: "Tax", names: ["Income tax", "VAT", "SSCL", "Withholding tax", "Customs duty", "Local council tax"] }];

export default async function TaxesPage() {
  const taxes = await prisma.tradeExpense.findMany({ where: { taxPeriod: { not: null } }, orderBy: [{ spentAt: "desc" }, { createdAt: "desc" }] });
  const years = new Map<string, typeof taxes>();
  for (const t of taxes) years.set(t.spentAt.toISOString().slice(0, 4), [...(years.get(t.spentAt.toISOString().slice(0, 4)) ?? []), t]);
  return (
    <div className="max-w-4xl">
      <BackLink href="/admin" label="Back to Dashboard" />
      <h1 className="font-serif text-3xl text-charcoal">Tax Payments</h1>
      <p className="mt-1 max-w-prose text-sm text-charcoal/65">A record of the tax you&apos;ve paid, with receipts. Each one also counts as an expense in your ledger, so don&apos;t add it there again.</p>
      <Panel className="mt-6" title="Add a tax payment"><ExpenseForm tax types={TAXES} today={todayInColombo()} /></Panel>
      {[...years].map(([year, rows]) => (
        <Panel key={year} className="mt-6" title={`Paid in ${year}`} action={<span className="font-serif text-xl text-charcoal">{moneyByCurrency(rows)}</span>}>
          <ExpenseList expenses={rows.map((t) => expenseRow(t))} types={TAXES} />
        </Panel>
      ))}
      {taxes.length === 0 && <p className="mt-6 text-sm text-charcoal/65">No tax payments recorded yet.</p>}
    </div>
  );
}
