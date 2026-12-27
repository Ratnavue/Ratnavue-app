import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { deleteDocumentFile } from "@/lib/business-documents";
import { StockError, sourcesProblem } from "@/lib/stock";
import { actorName } from "@/lib/activity";

// Deleting from the ledger keeps a copy of every row that goes, so it can be
// put back exactly as it was, ids and numbers included. The live tables never
// hold deleted rows, so nothing that reads them has to know about the bin.

export const BIN_DAYS = 30;

type Tx = Prisma.TransactionClient;
type Row = Record<string, unknown> & { id: string };

// In the order they're put back: whatever a row points at comes first.
const TABLES = ["supplier", "artisan", "manualCustomer", "businessDocument", "tradeSale", "stockLot", "stockItem", "stockUse", "tradeReturn", "tradeExpense", "expenseJewelryLink", "tradePayment", "itemNote", "stoneOut"] as const;
type Table = (typeof TABLES)[number];
type Snapshot = Partial<Record<Table, Row[]>>;

export const BIN_KINDS = { sale: "Sale", lot: "Lot", stones: "Stones in a lot", expense: "Expense", payment: "Payment", customer: "Customer", supplier: "Supplier", artisan: "Maker", document: "Business document" } as const;
export type BinKind = keyof typeof BIN_KINDS;

/** The rows of one thing and all that goes with it. Null when it's gone. */
const SNAPSHOTS: Record<BinKind, (tx: Tx, id: string) => Promise<Snapshot | null>> = {
  async sale(tx, id) {
    const sale = await tx.tradeSale.findUnique({ where: { id }, include: { stockUses: true, returns: true, expenses: true, payments: true, receivedLots: { select: { id: true } } } });
    if (!sale) return null;
    const { stockUses, returns, expenses, payments, receivedLots, ...row } = sale;
    const out: Snapshot = { tradeSale: [row], stockUse: stockUses, tradeReturn: returns, tradeExpense: expenses, tradePayment: payments };
    for (const { id: lotId } of receivedLots) {
      for (const [table, rows] of Object.entries((await SNAPSHOTS.lot(tx, lotId)) ?? {}) as [Table, Row[]][]) out[table] = [...(out[table] ?? []), ...rows];
    }
    return out;
  },
  async lot(tx, id) {
    const lot = await tx.stockLot.findUnique({ where: { id }, include: { stockItems: { include: { uses: true, outs: true } }, expenses: true, payments: true, notes: true } });
    if (!lot) return null;
    const { stockItems, expenses, payments, notes, ...row } = lot;
    const stockItem: Row[] = [];
    const stockUse: Row[] = [];
    const stoneOut: Row[] = [];
    for (const { uses, outs, ...item } of stockItems) {
      stockItem.push(item);
      stockUse.push(...uses);
      stoneOut.push(...outs);
    }
    return { stockLot: [row], stockItem, stockUse, stoneOut, tradeExpense: expenses, tradePayment: payments, itemNote: notes };
  },
  async stones(tx, id) {
    const item = await tx.stockItem.findUnique({ where: { id }, include: { outs: true } });
    if (!item) return null;
    const { outs, ...row } = item;
    return { stockItem: [row], stoneOut: outs };
  },
  async expense(tx, id) {
    const expense = await tx.tradeExpense.findUnique({ where: { id }, include: { jewelryLinks: true, payments: true } });
    if (!expense) return null;
    const { jewelryLinks, payments, ...row } = expense;
    return { tradeExpense: [row], expenseJewelryLink: jewelryLinks, tradePayment: payments };
  },
  artisan: async (tx, id) => one("artisan", await tx.artisan.findUnique({ where: { id } })),
  payment: async (tx, id) => one("tradePayment", await tx.tradePayment.findUnique({ where: { id } })),
  customer: async (tx, id) => one("manualCustomer", await tx.manualCustomer.findUnique({ where: { id } })),
  supplier: async (tx, id) => one("supplier", await tx.supplier.findUnique({ where: { id } })),
  document: async (tx, id) => one("businessDocument", await tx.businessDocument.findUnique({ where: { id } })),
};
const one = (table: Table, row: Row | null): Snapshot | null => (row ? { [table]: [row] } : null);

// Every table has these two; Prisma just has no type for "any of them".
interface AnyTable {
  deleteMany(args: { where: { id: { in: string[] } } }): Promise<unknown>;
  createMany(args: { data: Row[] }): Promise<unknown>;
  findMany(args: { where: { id: { in: string[] } }; select: { id: true } }): Promise<{ id: string }[]>;
}
const table = (tx: Tx, name: Table | "user" | "jewelryPiece") => tx[name] as unknown as AnyTable;

/** Deletes it and keeps a copy in the bin. False when it was already gone. */
export async function moveToBin(user: { name?: string | null; email?: string | null }, kind: BinKind, id: string, label: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const data = await SNAPSHOTS[kind](tx, id);
    if (!data) return false;
    const fileKeys = Object.values(data).flat().flatMap((row) => (typeof row.fileKey === "string" ? [row.fileKey] : []));
    await tx.deletedRecord.create({ data: { kind, label: label.slice(0, 300), data: JSON.parse(JSON.stringify(data)), fileKeys, byName: actorName(user) } });
    for (const name of [...TABLES].reverse()) {
      const ids = (data[name] ?? []).map((r) => r.id);
      if (ids.length > 0) await table(tx, name).deleteMany({ where: { id: { in: ids } } });
    }
    return true;
  });
}

// What a row can point at. Optional links to something since deleted are
// dropped; without a required one the row can't come back.
// `drop`: the row itself is left out instead (a link to a piece since deleted).
const LINKS: Partial<Record<Table, Record<string, { to: Table | "user" | "jewelryPiece"; needed?: string; drop?: true }>>> = {
  manualCustomer: { userId: { to: "user" } },
  tradeSale: { customerId: { to: "manualCustomer" } },
  stockLot: { supplierId: { to: "supplier" }, receivedFromSaleId: { to: "tradeSale" } },
  stockItem: { lotId: { to: "stockLot", needed: "The lot it was in has been deleted. Restore that first." } },
  stockUse: { itemId: { to: "stockItem", needed: "The stones that were sold are no longer in their lot. Restore the lot first." } },
  tradeExpense: { saleId: { to: "tradeSale", needed: "The sale it was on has been deleted. Restore that first." }, lotId: { to: "stockLot", needed: "The lot it was on has been deleted. Restore that first." }, artisanId: { to: "artisan" } },
  expenseJewelryLink: { expenseId: { to: "tradeExpense", drop: true }, jewelryId: { to: "jewelryPiece", drop: true } },
  tradePayment: { saleId: { to: "tradeSale", needed: "The sale it was for has been deleted. Restore that first." }, lotId: { to: "stockLot", needed: "The lot it was for has been deleted. Restore that first." }, returnId: { to: "tradeReturn", needed: "The return it was for has been removed." }, expenseId: { to: "tradeExpense", needed: "The expense it was for has been deleted. Restore that first." } },
};

export interface Restored {
  kind: BinKind;
  label: string;
  /** Lots whose contents or costs changed, for syncListingCosts. */
  lotIds: string[];
  /** Jewelry whose making expenses changed, for syncJewelryCosts. */
  jewelryIds: string[];
}

/** Puts it all back. Throws StockError when it can't be, saying why. */
export async function restoreFromBin(recordId: string): Promise<Restored> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "DeletedRecord" WHERE "id" = ${recordId} FOR UPDATE`;
    const record = await tx.deletedRecord.findUnique({ where: { id: recordId } });
    if (!record) throw new StockError("That's no longer in the recycle bin.");
    const data = record.data as unknown as Snapshot;

    for (const name of TABLES) {
      let rows = data[name] ?? [];
      for (const [field, { to, needed, drop }] of Object.entries(LINKS[name] ?? {})) {
        const ids = [...new Set(rows.map((r) => r[field]).filter((v): v is string => typeof v === "string"))];
        if (ids.length === 0) continue;
        const found = new Set((await table(tx, to).findMany({ where: { id: { in: ids } }, select: { id: true } })).map((r) => r.id));
        if (drop) {
          rows = rows.filter((row) => typeof row[field] !== "string" || found.has(row[field]));
          continue;
        }
        for (const row of rows) {
          if (typeof row[field] !== "string" || found.has(row[field])) continue;
          if (needed) throw new StockError(needed);
          row[field] = null;
        }
      }
      data[name] = rows;
      if (rows.length === 0) continue;
      if (name === "stockUse") {
        const sources = rows.map((r) => ({ itemId: String(r.itemId), quantity: Number(r.quantity) }));
        await tx.$queryRaw`SELECT "id" FROM "StockItem" WHERE "id" IN (${Prisma.join(sources.map((s) => s.itemId))}) ORDER BY "id" FOR UPDATE`;
        const problem = await sourcesProblem(tx, sources);
        if (problem) throw new StockError(`The stones it used have been used elsewhere since. ${problem}`);
      }
      await table(tx, name).createMany({ data: rows.map((row) => (name === "tradeReturn" ? { ...row, stones: row.stones ?? [] } : row)) });
    }
    await tx.deletedRecord.delete({ where: { id: recordId } });
    const lotIds = [...(data.stockLot ?? []).map((r) => r.id), ...[...(data.stockItem ?? []), ...(data.tradeExpense ?? [])].map((r) => r.lotId)].filter((v): v is string => typeof v === "string");
    const jewelryIds = (data.expenseJewelryLink ?? []).map((r) => String(r.jewelryId));
    return { kind: record.kind as BinKind, label: record.label, lotIds: [...new Set(lotIds)], jewelryIds: [...new Set(jewelryIds)] };
  });
}

/** Deletes for good, files included. */
export async function emptyFromBin(where: Prisma.DeletedRecordWhereInput): Promise<number> {
  const records = await prisma.deletedRecord.findMany({ where, select: { id: true, fileKeys: true } });
  for (const { id, fileKeys } of records) {
    await prisma.deletedRecord.deleteMany({ where: { id } });
    for (const key of fileKeys) await deleteDocumentFile(key).catch((error) => console.error(`Could not delete file ${key}:`, error));
  }
  return records.length;
}

/** For the daily job. */
export const purgeRecycleBin = (now = new Date()) => emptyFromBin({ deletedAt: { lt: new Date(now.getTime() - BIN_DAYS * 86_400_000) } });
