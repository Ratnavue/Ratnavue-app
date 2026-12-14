import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { Panel, Stat } from "@/components/admin/ledger/Panel";
import { MakingExpenseForm, MakingExpenseList } from "@/components/admin/ledger/MakingForms";
import { LinkButton } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { MAKING, MAKING_ROW, getArtisanOptions, makingRow } from "@/lib/making-costs";
import { makingTypeOptions } from "@/lib/making-costs-shared";
import { moneyByCurrency } from "@/lib/payments-shared";
import { getExpenseTypes } from "@/lib/trade";
import { todayInColombo } from "@/lib/trade-shared";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 30;
const FILTERS = [
  ["All", undefined],
  ["Not linked yet", "unlinked"],
  ["Shared by several pieces", "shared"],
] as const;

export default async function MakingCostsPage({ searchParams }: PageProps<"/admin/making-costs">) {
  const sp = await searchParams;
  const show = FILTERS.find(([, v]) => v && v === sp.show)?.[1];
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  // "Shared" can't be asked of the database directly: an expense linked to
  // two pieces or more is one whose second link exists.
  const sharedIds = show === "shared"
    ? (await prisma.expenseJewelryLink.groupBy({ by: ["expenseId"], having: { expenseId: { _count: { gt: 1 } } } })).map((g) => g.expenseId)
    : [];
  const where: Prisma.TradeExpenseWhereInput = {
    AND: [MAKING, show === "unlinked" ? { jewelryLinks: { none: {} } } : show === "shared" ? { id: { in: sharedIds } } : {}],
  };
  const today = todayInColombo();

  const [expenses, count, unlinked, artisans, types, totals] = await Promise.all([
    prisma.tradeExpense.findMany({ where, orderBy: [{ spentAt: "desc" }, { createdAt: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: MAKING_ROW }),
    prisma.tradeExpense.count({ where }),
    prisma.tradeExpense.findMany({ where: { AND: [MAKING, { jewelryLinks: { none: {} } }] }, select: { amount: true, currency: true } }),
    getArtisanOptions(),
    getExpenseTypes(),
    prisma.tradeExpense.findMany({ where: { AND: [MAKING, { spentAt: { gte: new Date(`${today.slice(0, 4)}-01-01T00:00:00Z`) } }] }, select: { amount: true, currency: true } }),
  ]);

  return (
    <div className="max-w-5xl">
      <BackLink href="/admin" label="Back to Dashboard" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">Making Costs</h1>
          <p className="mt-1 max-w-2xl text-sm text-charcoal/65">
            CAD design, casting, polishing and the rest. Link an expense to the pieces it was for and it&apos;s shared between them, equally or by the amount you set for each, each piece&apos;s part
            going on its cost price. Everything here also counts as an expense in the ledger, on the day it was paid.
          </p>
        </div>
        <LinkButton href="/admin/makers" variant="outline" size="sm">Makers &amp; designers</LinkButton>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Stat label={`Making costs in ${today.slice(0, 4)}`} value={moneyByCurrency(totals)} />
        <Stat label="Not linked to a piece yet" value={unlinked.length > 0 ? moneyByCurrency(unlinked) : "None"} hint={unlinked.length > 0 ? `${unlinked.length} ${unlinked.length === 1 ? "expense" : "expenses"}: not in any piece's cost yet` : undefined} loss={unlinked.length > 0} />
      </div>

      <Panel
        className="mt-6"
        title="Add a making expense"
        hint="Enter the whole amount once. It's divided between the pieces you link, now or later: equally, or set an amount for each."
        action={<Link href="/admin/expense-types" className="text-xs text-gold-deep underline">Edit expense types</Link>}
      >
        <MakingExpenseForm types={makingTypeOptions(types)} today={today} artisans={artisans} />
      </Panel>

      <Panel className="mt-6" title="Making expenses" hint="Each linked piece shows its part. Edit split to set an amount per piece; take a piece off with × and the others share its part.">
        <div className="mb-3 flex flex-wrap gap-2">
          {FILTERS.map(([label, value]) => (
            <Link
              key={label}
              href={value ? `/admin/making-costs?show=${value}` : "/admin/making-costs"}
              scroll={false}
              aria-current={show === value ? "true" : undefined}
              className={cn("rounded-full border px-3 py-1 text-xs", show === value ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/75")}
            >
              {label}
            </Link>
          ))}
        </div>
        <MakingExpenseList expenses={expenses.map(makingRow)} artisans={artisans} types={makingTypeOptions(types)} empty={show === "unlinked" ? "Every making expense is linked to a piece." : show === "shared" ? "No expense is shared by several pieces yet." : "No making expenses yet."} />
        <Pagination currentPage={page} totalPages={Math.max(1, Math.ceil(count / PAGE_SIZE))} searchParams={sp} />
      </Panel>
    </div>
  );
}
