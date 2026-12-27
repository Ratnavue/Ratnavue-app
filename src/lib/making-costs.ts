import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { latestFxRates } from "@/lib/export-intel/rates";
import { syncListingCosts } from "@/lib/stock";
import { MAKING_LINKS, linkParts, listingCurrency, makingShare, type MakingExpenseRow } from "@/lib/making-costs-shared";
import { costLinesTotal, editableExpense, ledgerDate } from "@/lib/trade-shared";
import { EXPENSE_PAYMENTS, expensePay } from "@/lib/expense-pay";

// Making expenses shared between jewelry pieces (see ExpenseJewelryLink in
// prisma/schema.prisma). Admin only: every caller checks that first.

const OTHER_COSTS = "Other costs";

/** Before a piece is first linked to a making expense: a cost price typed in
 * as one total becomes a cost line, so it stays part of the cost once the
 * cost is worked out from lines and making expenses. The same is done when
 * a listing takes stones from stock. */
export async function keepTypedCosts(jewelryIds: readonly string[]): Promise<void> {
  if (jewelryIds.length === 0) return;
  const typed = await prisma.jewelryPiece.findMany({
    where: { id: { in: [...jewelryIds] }, costPrice: { gt: 0 }, costLines: { none: {} }, makingCosts: { none: {} }, stockUses: { none: {} } },
    select: { id: true, costPrice: true },
  });
  if (typed.length > 0) await prisma.itemCostLine.createMany({ data: typed.map((p) => ({ jewelryId: p.id, label: OTHER_COSTS, amount: p.costPrice!, sortOrder: 0 })) });
}

/** Brings these pieces' cost prices up to date after their making expenses
 * changed: stones (if from stock) + cost lines + their part of each making
 * expense. Only for pieces whose making expenses changed, or that have some:
 * a piece with neither lines nor making expenses is left without a cost. */
export async function syncJewelryCosts(jewelryIds: Iterable<string>): Promise<void> {
  const ids = [...new Set(jewelryIds)];
  if (ids.length === 0) return;
  const pieces = await prisma.jewelryPiece.findMany({
    where: { id: { in: ids } },
    select: { id: true, market: true, costPrice: true, costLines: { select: { label: true, amount: true } }, makingCosts: MAKING_LINKS, _count: { select: { stockUses: true } } },
  });
  let lkrPerUsd: number | null | undefined;
  for (const piece of pieces) {
    if (piece._count.stockUses > 0) {
      await syncListingCosts({ jewelryId: piece.id });
      continue;
    }
    const currency = listingCurrency(piece.market);
    if (lkrPerUsd === undefined && piece.makingCosts.some((l) => l.expense.currency !== currency)) lkrPerUsd = (await latestFxRates()).get("LKR")?.rate ?? null;
    const making = makingShare(piece.makingCosts, currency, lkrPerUsd ?? null);
    const nothing = piece.costLines.length === 0 && piece.makingCosts.length === 0;
    const costPrice = nothing || making === null ? null : Math.round((costLinesTotal(piece.costLines) + making) * 100) / 100;
    if (costPrice !== piece.costPrice) await prisma.jewelryPiece.update({ where: { id: piece.id }, data: { costPrice } });
  }
}

/** Every piece sharing any of these expenses. */
export async function piecesSharing(expenseIds: readonly string[]): Promise<string[]> {
  if (expenseIds.length === 0) return [];
  const links = await prisma.expenseJewelryLink.findMany({ where: { expenseId: { in: [...expenseIds] } }, select: { jewelryId: true } });
  return [...new Set(links.map((l) => l.jewelryId))];
}

// ---------- For the pages ----------

/** What a making expense's row in a list needs. */
export const MAKING_ROW = {
  artisan: { select: { id: true, name: true, role: true } },
  jewelryLinks: { orderBy: { createdAt: "asc" }, select: { amount: true, jewelry: { select: { id: true, name: true, itemNumber: true } } } },
  payments: EXPENSE_PAYMENTS,
} satisfies Prisma.TradeExpenseInclude;

type MakingRowData = Prisma.TradeExpenseGetPayload<{ include: typeof MAKING_ROW }>;

export function makingRow(e: MakingRowData): MakingExpenseRow {
  const parts = linkParts(e.amount, e.jewelryLinks.map((l) => l.amount));
  return {
    id: e.id,
    category: e.category,
    amount: e.amount,
    currency: e.currency,
    date: ledgerDate(e.spentAt),
    note: e.note,
    hasFile: !!e.fileKey,
    artisan: e.artisan && { id: e.artisan.id, label: e.artisan.name },
    edit: editableExpense(e),
    pieces: e.jewelryLinks.map((l, i) => ({ id: l.jewelry.id, label: `${l.jewelry.itemNumber} · ${l.jewelry.name}`, amount: l.amount, part: parts[i] })),
    pay: expensePay(e),
  };
}

/** Makers and designers, for choosing one. */
export async function getArtisanOptions(): Promise<{ id: string; label: string }[]> {
  const artisans = await prisma.artisan.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, role: true } });
  return artisans.map((a) => ({ id: a.id, label: [a.name, a.role].filter(Boolean).join(" · ") }));
}

/** Which expenses can be shared with pieces: not on a sale or a lot, nor tax. */
export const SHAREABLE: Prisma.TradeExpenseWhereInput = { saleId: null, lotId: null, taxPeriod: null };

/** A making expense: recorded as one, paid to a maker, or shared with pieces
 * (a general expense can be linked to pieces later). */
export const MAKING: Prisma.TradeExpenseWhereInput = { ...SHAREABLE, OR: [{ isMaking: true }, { artisanId: { not: null } }, { jewelryLinks: { some: {} } }] };
