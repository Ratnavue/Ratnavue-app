import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { StockBook } from "@/lib/stock";
import { formatQuantity } from "@/lib/stock-shared";
import { lotCode } from "@/lib/trade-shared";

// Stones with someone else. Admin only: every caller checks that first.

const OUT_INCLUDE = {
  item: { select: { name: true, unit: true, lot: { select: { id: true, number: true } } } },
  gemstone: { select: { id: true, name: true, itemNumber: true } },
  jewelry: { select: { id: true, name: true, itemNumber: true } },
} satisfies Prisma.StoneOutInclude;

type OutRow = Prisma.StoneOutGetPayload<{ include: typeof OUT_INCLUDE }>;

function describe(out: OutRow): { what: string; href: string } {
  if (out.item) return { what: `${formatQuantity(out.quantity ?? 0, out.item.unit)} ${out.item.name} (${lotCode(out.item.lot.number)})`, href: `/admin/lots/${out.item.lot.id}` };
  const listing = out.gemstone ?? out.jewelry;
  return { what: listing ? `${listing.name} (${listing.itemNumber})` : "Stones", href: `/admin/${out.gemstone ? "gems" : "jewelry"}/${listing?.id}` };
}

export async function getStonesOut(where: Prisma.StoneOutWhereInput, orderBy: Prisma.StoneOutOrderByWithRelationInput[], take?: number) {
  const rows = await prisma.stoneOut.findMany({ where, orderBy, take, include: OUT_INCLUDE });
  return rows.map((out) => ({ out, ...describe(out) }));
}

/** Names already used, plus suppliers', to pick from. */
export async function getHolders(): Promise<string[]> {
  const [used, suppliers] = await Promise.all([prisma.stoneOut.findMany({ distinct: ["holder"], select: { holder: true } }), prisma.supplier.findMany({ select: { name: true } })]);
  return [...new Set([...used.map((u) => u.holder), ...suppliers.map((s) => s.name)])].sort((a, b) => a.localeCompare(b));
}

/** Stones in lots that can be handed over: not used and not out already. */
export function outChoices(book: StockBook) {
  return book.lots.flatMap((lot) =>
    lot.stockItems.flatMap((item) => {
      const free = Math.round((item.left - item.outs.reduce((n, o) => n + (o.quantity ?? 0), 0)) * 1000) / 1000;
      return free > 0 ? [{ id: item.id, label: `${item.name} · ${lotCode(lot.number)} (${formatQuantity(free, item.unit)})`, unit: item.unit, free }] : [];
    }),
  );
}
