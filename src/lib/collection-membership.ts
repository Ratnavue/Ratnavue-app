import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getAllCollections } from "@/lib/collections";
import { getAllSubcultureContent } from "@/lib/subculture-content";
import type { CollectionPickerData } from "@/components/admin/CollectionPicker";

// Which collections one gemstone or jewelry piece is in, as picked on its
// own create/edit form (the Collections admin page edits the same rows from
// the collection's side). Open to anyone who can save the item's form —
// ADMIN, or STAFF with the catalog area and access to the item's store
// (the catalog actions check that before calling syncItemCollections).
// Creating, editing and deleting collections themselves stays ADMIN only.

export type CollectionTarget = { gemstoneId: string } | { jewelryId: string };

/** The form field that says the picker was on the form, so a submit
 * without it (a STAFF form) never empties an item's collections. */
export const COLLECTIONS_FIELD_MARKER = "collectionsField";

/** Every collection, and the ones this item is already in (none for a new item). */
export async function getCollectionPickerData(target?: CollectionTarget): Promise<CollectionPickerData> {
  const [defs, rows] = await Promise.all([
    getAllCollections(),
    target ? prisma.subcultureCollectionItem.findMany({ where: target, select: { collection: true } }) : Promise.resolve([]),
  ]);
  return {
    options: defs.map((d) => ({ key: d.key, label: d.label, emoji: d.emoji })),
    selected: rows.map((r) => r.collection),
  };
}

/**
 * Puts the item in exactly the collections ticked on its form: adds it to
 * the end of newly ticked ones, takes it out of unticked ones. Does nothing
 * when the submitted form had no picker on it. The caller has already
 * checked the user may edit this item.
 */
export async function syncItemCollections(target: CollectionTarget, formData: FormData): Promise<void> {
  if (formData.get(COLLECTIONS_FIELD_MARKER) !== "1") return;
  const defs = await getAllCollections();
  const known = new Set(defs.map((d) => d.key));
  const wanted = new Set(formData.getAll("collections").map(String).filter((k) => known.has(k)));

  const current = await prisma.subcultureCollectionItem.findMany({ where: target, select: { id: true, collection: true } });
  const have = new Set(current.map((r) => r.collection));
  const remove = current.filter((r) => !wanted.has(r.collection));
  const add = [...wanted].filter((k) => !have.has(k));
  if (remove.length === 0 && add.length === 0) return;

  if (remove.length > 0) await prisma.subcultureCollectionItem.deleteMany({ where: { id: { in: remove.map((r) => r.id) } } });
  for (const collection of add) {
    const count = await prisma.subcultureCollectionItem.count({ where: { collection } });
    await prisma.subcultureCollectionItem.create({ data: { collection, ...target, sortOrder: count } });
  }

  // The changed collections' public pages, the home page's Collections row
  // and the sitemap (which lists only collections with items).
  const content = await getAllSubcultureContent(defs);
  for (const key of [...add, ...remove.map((r) => r.collection)]) {
    const slug = content[key]?.urlSlug;
    if (slug) revalidatePath(`/collections/${slug}`);
  }
  revalidatePath("/admin/alt-collections");
  revalidatePath("/sitemap.xml");
  revalidateTag("home-collections", { expire: 0 });
  revalidatePath("/");
  revalidatePath("/lk");
}
