import type { Prisma, PrismaClient } from "@prisma/client";
import { recomputeJewelryAvailability } from "@/lib/orders";

// Stock for jewelry variants, which can have several units each (see
// JewelryVariant.quantity/reservedCount/soldCount). Every change of a
// variant's stock goes through here, so the counts, each order line's
// variantHold and the derived stockStatus never disagree:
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

/** Holds one unit of each line's variant for an unpaid order. Throws
 * ITEM_UNAVAILABLE when any has none left, so the caller's transaction
 * rolls back. Lines without a variant are skipped. */
export async function reserveVariantUnits(tx: Tx, orderId: string): Promise<void> {
  const lines = await tx.orderItem.findMany({ where: { orderId, jewelryVariantId: { not: null } }, select: { id: true, jewelryVariantId: true } });
  for (const line of lines) {
    const res = await tx.jewelryVariant.updateMany({
      where: { id: line.jewelryVariantId!, quantity: { gte: 1 } },
      data: { quantity: { decrement: 1 }, reservedCount: { increment: 1 } },
    });
    if (res.count !== 1) throw new Error("ITEM_UNAVAILABLE");
    await tx.orderItem.update({ where: { id: line.id }, data: { variantHold: "RESERVED" } });
  }
  await syncVariantStatus(tx, lines.map((l) => l.jewelryVariantId!));
}

/** Marks each line's unit sold — the one it held, or one off the shelf
 * when it held none (a card payment never reserves). */
export async function sellVariantUnits(tx: Tx, lines: VariantLine[]): Promise<void> {
  const variantLines = lines.filter((l) => l.jewelryVariantId);
  for (const line of variantLines) {
    const id = line.jewelryVariantId!;
    if (line.variantHold === "SOLD") continue;
    const fromHeld = line.variantHold === "RESERVED"
      ? (await tx.jewelryVariant.updateMany({ where: { id, reservedCount: { gte: 1 } }, data: { reservedCount: { decrement: 1 }, soldCount: { increment: 1 } } })).count
      : 0;
    if (fromHeld === 0) {
      const fromShelf = await tx.jewelryVariant.updateMany({ where: { id, quantity: { gte: 1 } }, data: { quantity: { decrement: 1 }, soldCount: { increment: 1 } } });
      // Paid for after the last unit went elsewhere: still recorded as sold.
      if (fromShelf.count === 0) await tx.jewelryVariant.updateMany({ where: { id }, data: { soldCount: { increment: 1 } } });
    }
    await tx.orderItem.update({ where: { id: line.id }, data: { variantHold: "SOLD" } });
  }
  await syncVariantStatus(tx, variantLines.map((l) => l.jewelryVariantId!));
}

/** Puts back on sale the unit each line holds, if it holds one in one of
 * the given states. Never touches a line holding nothing. */
export async function releaseVariantUnits(tx: Tx, lines: VariantLine[], from: VariantHold[]): Promise<void> {
  const released: string[] = [];
  for (const line of lines) {
    const hold = line.variantHold as VariantHold | null | undefined;
    if (!line.jewelryVariantId || !hold || !from.includes(hold)) continue;
    const counter = hold === "RESERVED" ? "reservedCount" : "soldCount";
    await tx.jewelryVariant.updateMany({
      where: { id: line.jewelryVariantId, [counter]: { gte: 1 } },
      data: { [counter]: { decrement: 1 }, quantity: { increment: 1 } },
    });
    await tx.orderItem.update({ where: { id: line.id }, data: { variantHold: null } });
    released.push(line.jewelryVariantId);
  }
  await syncVariantStatus(tx, released);
}
