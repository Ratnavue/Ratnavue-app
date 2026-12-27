import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { Panel, Stat } from "@/components/admin/ledger/Panel";
import { ArtisanDialog, DeleteArtisan, MakingExpenseForm, MakingExpenseList } from "@/components/admin/ledger/MakingForms";
import { MAKING_ROW, getArtisanOptions, makingRow } from "@/lib/making-costs";
import { makingTypeOptions } from "@/lib/making-costs-shared";
import { moneyByCurrency } from "@/lib/payments-shared";
import { expensePay } from "@/lib/expense-pay";
import { getExpenseTypes } from "@/lib/trade";
import { todayInColombo } from "@/lib/trade-shared";
import { ContactLinks } from "@/components/admin/ContactLinks";

export default async function MakerPage({ params }: PageProps<"/admin/makers/[id]">) {
  const { id } = await params;
  const [maker, artisans, types] = await Promise.all([
    prisma.artisan.findUnique({ where: { id }, include: { expenses: { orderBy: [{ spentAt: "desc" }, { createdAt: "desc" }], include: MAKING_ROW } } }),
    getArtisanOptions(),
    getExpenseTypes(),
  ]);
  if (!maker) notFound();
  const year = todayInColombo().slice(0, 4);
  const thisYear = maker.expenses.filter((e) => e.spentAt.toISOString().startsWith(year));
  const t = await getTranslations("admin.ledger.maker");
  const pieces = new Set(maker.expenses.flatMap((e) => e.jewelryLinks.map((l) => l.jewelry.id)));
  // Work on credit: only its payments are paid, the rest is still owed to them.
  const balances = maker.expenses.map((e) => expensePay(e).balance);
  const paid = moneyByCurrency(balances.map((b) => ({ amount: b.paid, currency: b.currency })));
  const owing = balances.filter((b) => b.owed > 0);
  const owed = moneyByCurrency(owing.map((b) => ({ amount: b.owed, currency: b.currency })));

  return (
    <div>
      <BackLink href="/admin/makers" label={t("back")} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="font-serif text-3xl text-charcoal [overflow-wrap:anywhere]">{maker.name}</h1>
        <ArtisanDialog key={maker.updatedAt.getTime()} initial={maker} />
      </div>
      <p className="mt-2 text-sm text-charcoal/75 [overflow-wrap:anywhere]">{[maker.role, maker.address].filter(Boolean).join(" · ")}{" "}<ContactLinks phone={maker.phone} whatsapp={maker.whatsapp} email={maker.email} />{!maker.role && !maker.address && !maker.phone && !maker.whatsapp && !maker.email && t("noContact")}</p>
      {maker.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/75">{maker.note}</p>}

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("workInAll")} value={moneyByCurrency(maker.expenses)} hint={t("expenseCount", { count: maker.expenses.length })} />
        <Stat label={t("paidInAll")} value={paid} hint={t("workIn", { year, amount: moneyByCurrency(thisYear) })} />
        <Stat label={t("stillOwed")} value={owed} loss={owing.length > 0} hint={owing.length > 0 ? t("owedCount", { count: owing.length }) : t("nothingOwed")} />
        <Stat label={t("pieces")} value={String(pieces.size)} hint={t("piecesHint")} />
      </div>

      <Panel className="mt-6" title={t("recordTitle")} hint={t("recordHint")}>
        <MakingExpenseForm types={makingTypeOptions(types)} today={todayInColombo()} artisans={artisans} defaultArtisanId={maker.id} />
      </Panel>

      <Panel className="mt-6" title={t("paidTitle")}>
        <MakingExpenseList expenses={maker.expenses.map(makingRow)} artisans={artisans} types={makingTypeOptions(types)} showArtisan={false} empty={t("empty")} />
      </Panel>

      {maker.expenses.length === 0 && <div className="mt-6"><DeleteArtisan id={maker.id} name={maker.name} /></div>}
    </div>
  );
}
