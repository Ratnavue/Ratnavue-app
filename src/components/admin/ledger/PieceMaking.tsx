import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Panel } from "@/components/admin/ledger/Panel";
import { LinkExistingExpense, MakingExpenseForm, MakingExpenseList } from "@/components/admin/ledger/MakingForms";
import { MAKING, MAKING_ROW, getArtisanOptions, makingRow } from "@/lib/making-costs";
import { listingCurrency, makingShare, makingTypeOptions } from "@/lib/making-costs-shared";
import { latestFxRates } from "@/lib/export-intel/rates";
import { getExpenseTypes } from "@/lib/trade";
import { ledgerDate, ledgerMoney, todayInColombo } from "@/lib/trade-shared";

const OFFERED = 50;

/** A jewelry piece's making costs, on its admin page. ADMIN only: the page
 * decides who sees it. */
export async function PieceMaking({ piece }: { piece: { id: string; name: string; itemNumber: string; market: string } }) {
  const [linked, offered, artisans, types, rates] = await Promise.all([
    prisma.tradeExpense.findMany({ where: { jewelryLinks: { some: { jewelryId: piece.id } } }, orderBy: [{ spentAt: "desc" }, { createdAt: "desc" }], include: MAKING_ROW }),
    prisma.tradeExpense.findMany({
      where: { AND: [MAKING, { jewelryLinks: { none: { jewelryId: piece.id } } }] },
      orderBy: [{ spentAt: "desc" }, { createdAt: "desc" }],
      take: OFFERED,
      select: { id: true, category: true, amount: true, currency: true, spentAt: true, artisan: { select: { name: true } }, _count: { select: { jewelryLinks: true } } },
    }),
    getArtisanOptions(),
    getExpenseTypes(),
    latestFxRates(),
  ]);
  const currency = listingCurrency(piece.market);
  const total = makingShare(linked.map((e) => ({ jewelryId: piece.id, expense: { ...e, jewelryLinks: e.jewelryLinks.map((l) => ({ jewelryId: l.jewelry.id, amount: l.amount })) } })), currency, rates.get("LKR")?.rate ?? null);

  return (
    <Panel
      className="mt-6"
      title="Making costs"
      hint={
        linked.length === 0
          ? "Casting, polishing, CAD design... Each is shared between the pieces it's linked to (equally, or by the amounts you set), and this piece's part goes on its cost price."
          : `This piece's part: ${total === null ? "not known until there's an exchange rate" : ledgerMoney(total, currency)}, already in its cost price.`
      }
      action={<Link href="/admin/making-costs" className="text-xs text-gold-deep underline">All making costs</Link>}
    >
      <MakingExpenseList expenses={linked.map(makingRow)} artisans={artisans} types={makingTypeOptions(types)} empty="None linked to this piece yet." />
      <div className="mt-5 border-t border-border-subtle pt-5">
        <p className="mb-3 text-sm text-charcoal/75">Add a cost for this piece alone:</p>
        <MakingExpenseForm types={makingTypeOptions(types)} today={todayInColombo()} artisans={artisans} piece={{ id: piece.id, label: `${piece.itemNumber} · ${piece.name}`, currency }} />
      </div>
      {offered.length > 0 && (
        <div className="mt-5 border-t border-border-subtle pt-5">
          <LinkExistingExpense
            jewelryId={piece.id}
            expenses={offered.map((e) => ({
              id: e.id,
              label: [e.category, ledgerMoney(e.amount, e.currency), ledgerDate(e.spentAt), e.artisan?.name, e._count.jewelryLinks > 0 ? `shared by ${e._count.jewelryLinks}` : "not linked yet"].filter(Boolean).join(" · "),
            }))}
          />
        </div>
      )}
    </Panel>
  );
}
