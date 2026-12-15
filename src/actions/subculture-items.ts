"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { marketFilterFor, requireAdmin, requireMarketAccess, requireStaffArea } from "@/lib/rbac";
import { getCollectionDef } from "@/lib/collections";
import { getSubcultureContent } from "@/lib/subculture-content";
import type { ActionResult } from "./auth";

// Revalidates the collection's current public URL (its admin-editable
// urlSlug, not its key), plus the sitemap, which lists only collections
// that have items.
async function revalidateCollection(key: string) {
  const content = await getSubcultureContent(key).catch(() => null);
  if (content) revalidatePath(`/collections/${content.urlSlug}`);
  revalidatePath("/admin/alt-collections");
  revalidatePath("/admin/collection-order");
  revalidatePath("/sitemap.xml");
  revalidateTag("home-collections", { expire: 0 });
}

export async function addCollectionItem(input: {
  collection: string;
  gemstoneId: string | null;
  jewelryId: string | null;
}): Promise<ActionResult> {
  await requireAdmin();
  if (!(await getCollectionDef(input.collection))) return { ok: false, error: "Unknown collection." };
  if (!input.gemstoneId && !input.jewelryId) return { ok: false, error: "Pick a gemstone or jewelry piece to add." };
  if (input.gemstoneId && input.jewelryId) return { ok: false, error: "Pick only one item — a gemstone or a jewelry piece, not both." };

  const existing = await prisma.subcultureCollectionItem.findFirst({
    where: input.gemstoneId ? { collection: input.collection, gemstoneId: input.gemstoneId } : { collection: input.collection, jewelryId: input.jewelryId },
  });
  if (existing) return { ok: false, error: "That item is already in this collection." };

  const count = await prisma.subcultureCollectionItem.count({ where: { collection: input.collection } });
  await prisma.subcultureCollectionItem.create({
    data: {
      collection: input.collection,
      gemstoneId: input.gemstoneId,
      jewelryId: input.jewelryId,
      sortOrder: count,
    },
  });

  await revalidateCollection(input.collection);
  return { ok: true };
}

export async function removeCollectionItem(id: string): Promise<ActionResult> {
  await requireAdmin();
  const item = await prisma.subcultureCollectionItem.delete({ where: { id } });
  await revalidateCollection(item.collection);
  return { ok: true };
}

export async function setCollectionItemFeatured(id: string, featured: boolean): Promise<ActionResult> {
  await requireAdmin();
  const item = await prisma.subcultureCollectionItem.update({ where: { id }, data: { featured } });
  await revalidateCollection(item.collection);
  return { ok: true };
}

const withMarket = { gemstone: { select: { market: true } }, jewelry: { select: { market: true } } } as const;
const marketOf = (row: { gemstone: { market: string } | null; jewelry: { market: string } | null }) => (row.gemstone ?? row.jewelry)?.market ?? null;

/** Swaps this item's sortOrder with its neighbor in the given direction —
 * the simplest reordering UI that doesn't need a drag-and-drop library
 * (none exists in this codebase; PromotionItemsManager doesn't reorder at
 * all, so this is the nearest precedent).
 *
 * Open to ADMIN and to STAFF with the catalog area (Admin → Collection
 * Order). A STAFF member scoped to one store moves only that store's items,
 * past the other store's: each storefront shows only its own items, so
 * that is the order its visitors see. */
export async function moveCollectionItem(id: string, direction: "up" | "down"): Promise<ActionResult> {
  const user = await requireStaffArea("catalog");
  const item = await prisma.subcultureCollectionItem.findUnique({ where: { id }, include: withMarket });
  if (!item) return { ok: false, error: "Item not found." };
  const market = marketOf(item);
  if (user.role !== "ADMIN") {
    if (!market) return { ok: false, error: "Item not found." };
    await requireMarketAccess(user, market);
  }

  const scope = marketFilterFor(user);
  const siblings = (
    await prisma.subcultureCollectionItem.findMany({
      where: { collection: item.collection },
      orderBy: { sortOrder: "asc" },
      include: withMarket,
    })
  ).filter((s) => !scope || marketOf(s) === scope);
  const index = siblings.findIndex((s) => s.id === id);
  const swapIndex = direction === "up" ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= siblings.length) return { ok: true }; // already at an edge, no-op

  const neighbor = siblings[swapIndex];
  await prisma.$transaction([
    prisma.subcultureCollectionItem.update({ where: { id: item.id }, data: { sortOrder: neighbor.sortOrder } }),
    prisma.subcultureCollectionItem.update({ where: { id: neighbor.id }, data: { sortOrder: item.sortOrder } }),
  ]);

  await revalidateCollection(item.collection);
  return { ok: true };
}
