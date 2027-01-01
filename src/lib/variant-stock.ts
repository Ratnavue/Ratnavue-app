import type { Prisma, PrismaClient } from "@prisma/client";
import { recomputeJewelryAvailability } from "@/lib/orders";

// Stock for jewelry variants, which can have several units each (see
// JewelryVariant.quantity/reservedCount/soldCount). Every change of a
// variant's stock goes through here, so the counts, each order line's
// variantHold and the derived stockStatus never disagree:
// An order line moves as many units as its quantity.
//   reserve  on sale -> held     (an unpaid wire/COD/manual order)
//   sell     held or on sale -> sold   (the order is paid)
//   release  held or sold -> on sale   (cancelled, failed, refunded, deleted)
// stockStatus stays AVAILABLE while any unit is on sale, so every existing
// "is it buyable" check keeps working unchanged.

type Tx = Prisma.TransactionClient | PrismaClient;

export type VariantHold = "RESERVED" | "SOLD";

interface VariantLine {
  id: string;
  jewelryId: string | null;
  jewelryVariantId: string | null;
  variantHold?: string | null;
  /** Units on this line; 1 when missing. */
  quantity?: number;
}

function unitsOf(line: { quantity?: number }): number {
  return line.quantity && line.quantity > 0 ? line.quantity : 1;
}

/** Sets each variant's stockStatus from its unit counts, then its piece's summary. */
export async function syncVariantStatus(tx: Tx, variantIds: string[]): Promise<void> {
  const ids = [...new Set(variantIds)];
  if (ids.length === 0) return;
  const variants = await tx.jewelryVariant.findMany({ where: { id: { in: ids } }, select: { id: true, jewelryId: true, quantity: true, reservedCount: true } });
  for (const v of variants) {
    const stockStatus = v.quantity > 0 ? "AVAILABLE" : v.reservedCount > 0 ? "RESERVED" : "SOLD";
    await tx.jewelryVariant.update({ where: { id: v.id }, data: { stockStatus } });
  }
  await recomputeJewelryAvailability(tx, variants.map((v) => v.jewelryId));
}

/** Holds each line's units of its variant for an unpaid order. Throws
 * ITEM_UNAVAILABLE when any has none left, so the caller's transaction
 * rolls back. Lines without a variant are skipped. A variant in
 * `alreadyHeld` (a unit out with a promoter, now sold) isn't taken off
 * the shelf again: the line takes over that held unit. */
export async function reserveVariantUnits(tx: Tx, orderId: string, alreadyHeld: string[] = []): Promise<void> {
  const lines = await tx.orderItem.findMany({ where: { orderId, jewelryVariantId: { not: null } }, select: { id: true, jewelryVariantId: true, quantity: true } });
  for (const line of lines) {
    const n = unitsOf(line);
    const res = alreadyHeld.includes(line.jewelryVariantId!)
      ? await tx.jewelryVariant.updateMany({ where: { id: line.jewelryVariantId!, reservedCount: { gte: n } }, data: { updatedAt: new Date() } })
      : await tx.jewelryVariant.updateMany({
          where: { id: line.jewelryVariantId!, quantity: { gte: n } },
          data: { quantity: { decrement: n }, reservedCount: { increment: n } },
        });
    if (res.count !== 1) throw new Error("ITEM_UNAVAILABLE");
    await tx.orderItem.update({ where: { id: line.id }, data: { variantHold: "RESERVED" } });
  }
  await syncVariantStatus(tx, lines.map((l) => l.jewelryVariantId!));
}

/** Marks each line's units sold — the ones it held, or off the shelf
 * when it held none (a card payment never reserves). */
export async function sellVariantUnits(tx: Tx, lines: VariantLine[]): Promise<void> {
  const variantLines = lines.filter((l) => l.jewelryVariantId);
  for (const line of variantLines) {
    const id = line.jewelryVariantId!;
    const n = unitsOf(line);
    if (line.variantHold === "SOLD") continue;
    const fromHeld = line.variantHold === "RESERVED"
      ? (await tx.jewelryVariant.updateMany({ where: { id, reservedCount: { gte: n } }, data: { reservedCount: { decrement: n }, soldCount: { increment: n } } })).count
      : 0;
    if (fromHeld === 0) {
      const fromShelf = await tx.jewelryVariant.updateMany({ where: { id, quantity: { gte: n } }, data: { quantity: { decrement: n }, soldCount: { increment: n } } });
      // Paid for after the units went elsewhere: what's left goes, and the
      // sale is still recorded in full.
      if (fromShelf.count === 0) await tx.jewelryVariant.updateMany({ where: { id }, data: { quantity: 0, soldCount: { increment: n } } });
    }
    await tx.orderItem.update({ where: { id: line.id }, data: { variantHold: "SOLD" } });
  }
  await syncVariantStatus(tx, variantLines.map((l) => l.jewelryVariantId!));
}

/** Puts back on sale the units each line holds, if it holds them in one
 * of the given states. Never touches a line holding nothing. */
export async function releaseVariantUnits(tx: Tx, lines: VariantLine[], from: VariantHold[]): Promise<void> {
  const released: string[] = [];
  for (const line of lines) {
    const hold = line.variantHold as VariantHold | null | undefined;
    if (!line.jewelryVariantId || !hold || !from.includes(hold)) continue;
    const counter = hold === "RESERVED" ? "reservedCount" : "soldCount";
    const n = unitsOf(line);
    await tx.jewelryVariant.updateMany({
      where: { id: line.jewelryVariantId, [counter]: { gte: n } },
      data: { [counter]: { decrement: n }, quantity: { increment: n } },
    });
    await tx.orderItem.update({ where: { id: line.id }, data: { variantHold: null } });
    released.push(line.jewelryVariantId);
  }
  await syncVariantStatus(tx, released);
}

/** One unit of a variant, taken out by a promoter (lib/promoter-memos.ts):
 * on sale -> held. Throws ITEM_UNAVAILABLE when none is left. */
export async function holdVariantUnit(tx: Tx, variantId: string): Promise<void> {
  const res = await tx.jewelryVariant.updateMany({ where: { id: variantId, quantity: { gte: 1 } }, data: { quantity: { decrement: 1 }, reservedCount: { increment: 1 } } });
  if (res.count !== 1) throw new Error("ITEM_UNAVAILABLE");
  await syncVariantStatus(tx, [variantId]);
}

/** That unit back from the promoter: held -> on sale. */
export async function releaseHeldVariantUnit(tx: Tx, variantId: string): Promise<void> {
  await tx.jewelryVariant.updateMany({ where: { id: variantId, reservedCount: { gte: 1 } }, data: { reservedCount: { decrement: 1 }, quantity: { increment: 1 } } });
  await syncVariantStatus(tx, [variantId]);
}
