import Link from "next/link";
import { getTranslations } from "next-intl/server";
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
  ["all", undefined],
  ["unlinked", "unlinked"],
  ["shared", "shared"],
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
  const [t, tCommon] = await Promise.all([getTranslations("admin.ledger.makingCosts"), getTranslations("admin.common")]);

  return (
    <div className="max-w-5xl">
      <BackLink href="/admin" label={tCommon("backToDashboard")} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-charcoal/65">{t("intro")}</p>
        </div>
        <LinkButton href="/admin/makers" variant="outline" size="sm">{t("makers")}</LinkButton>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Stat label={t("inYear", { year: today.slice(0, 4) })} value={moneyByCurrency(totals)} />
        <Stat label={t("unlinked")} value={unlinked.length > 0 ? moneyByCurrency(unlinked) : t("none")} hint={unlinked.length > 0 ? t("unlinkedHint", { count: unlinked.length }) : undefined} loss={unlinked.length > 0} />
      </div>

      <Panel
        className="mt-6"
        title={t("addTitle")}
        hint={t("addHint")}
        action={<Link href="/admin/expense-types" className="text-xs text-gold-deep underline">{t("editTypes")}</Link>}
      >
        <MakingExpenseForm types={makingTypeOptions(types)} today={today} artisans={artisans} />
      </Panel>

      <Panel className="mt-6" title={t("listTitle")} hint={t("listHint")}>
        <div className="mb-3 flex flex-wrap gap-2">
          {FILTERS.map(([key, value]) => (
            <Link
              key={key}
              href={value ? `/admin/making-costs?show=${value}` : "/admin/making-costs"}
              scroll={false}
              aria-current={show === value ? "true" : undefined}
              className={cn("rounded-full border px-3 py-1 text-xs", show === value ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/75")}
            >
              {t(`filter.${key}`)}
            </Link>
          ))}
        </div>
        <MakingExpenseList expenses={expenses.map(makingRow)} artisans={artisans} types={makingTypeOptions(types)} empty={show === "unlinked" ? t("allLinked") : show === "shared" ? t("noneShared") : t("empty")} />
        <Pagination currentPage={page} totalPages={Math.max(1, Math.ceil(count / PAGE_SIZE))} searchParams={sp} />
      </Panel>
    </div>
  );
}
