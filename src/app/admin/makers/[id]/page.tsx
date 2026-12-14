import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { Panel, Stat } from "@/components/admin/ledger/Panel";
import { ArtisanDialog, DeleteArtisan, MakingExpenseForm, MakingExpenseList } from "@/components/admin/ledger/MakingForms";
import { MAKING_ROW, getArtisanOptions, makingRow } from "@/lib/making-costs";
import { makingTypeOptions } from "@/lib/making-costs-shared";
import { moneyByCurrency } from "@/lib/payments-shared";
import { getExpenseTypes } from "@/lib/trade";
import { todayInColombo } from "@/lib/trade-shared";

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
  const pieces = new Set(maker.expenses.flatMap((e) => e.jewelryLinks.map((l) => l.jewelry.id)));

  return (
    <div className="max-w-5xl">
      <BackLink href="/admin/makers" label="Back to Makers & Designers" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="font-serif text-3xl text-charcoal [overflow-wrap:anywhere]">{maker.name}</h1>
        <ArtisanDialog key={maker.updatedAt.getTime()} initial={maker} />
      </div>
      <p className="mt-2 text-sm text-charcoal/75 [overflow-wrap:anywhere]">{[maker.role, maker.phone, maker.email, maker.address].filter(Boolean).join(" · ") || "No contact details"}</p>
      {maker.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/75">{maker.note}</p>}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Paid in all" value={moneyByCurrency(maker.expenses)} hint={`${maker.expenses.length} ${maker.expenses.length === 1 ? "expense" : "expenses"}`} />
        <Stat label={`Paid in ${year}`} value={moneyByCurrency(thisYear)} />
        <Stat label="Pieces worked on" value={String(pieces.size)} hint="Linked to their expenses" />
      </div>

      <Panel className="mt-6" title="Record a payment to them" hint="Its type comes from your expense types. Share it with the pieces it was for, now or later.">
        <MakingExpenseForm types={makingTypeOptions(types)} today={todayInColombo()} artisans={artisans} defaultArtisanId={maker.id} />
      </Panel>

      <Panel className="mt-6" title="What you've paid them">
        <MakingExpenseList expenses={maker.expenses.map(makingRow)} artisans={artisans} types={makingTypeOptions(types)} showArtisan={false} empty="Nothing recorded yet." />
      </Panel>

      {maker.expenses.length === 0 && <div className="mt-6"><DeleteArtisan id={maker.id} name={maker.name} /></div>}
    </div>
  );
}
