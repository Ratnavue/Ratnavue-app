import { getTranslations } from "next-intl/server";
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
  const [t, tCommon] = await Promise.all([getTranslations("admin.ledger.taxes"), getTranslations("admin.common")]);
  const years = new Map<string, typeof taxes>();
  for (const tax of taxes) years.set(tax.spentAt.toISOString().slice(0, 4), [...(years.get(tax.spentAt.toISOString().slice(0, 4)) ?? []), tax]);
  return (
    <div className="max-w-4xl">
      <BackLink href="/admin" label={tCommon("backToDashboard")} />
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-1 max-w-prose text-sm text-charcoal/65">{t("intro")}</p>
      <Panel className="mt-6" title={t("add")}><ExpenseForm tax types={TAXES} today={todayInColombo()} /></Panel>
      {[...years].map(([year, rows]) => (
        <Panel key={year} className="mt-6" title={t("paidIn", { year })} action={<span className="font-serif text-xl text-charcoal">{moneyByCurrency(rows)}</span>}>
          <ExpenseList expenses={rows.map((row) => expenseRow(row))} types={TAXES} />
        </Panel>
      ))}
      {taxes.length === 0 && <p className="mt-6 text-sm text-charcoal/65">{t("empty")}</p>}
    </div>
  );
}
