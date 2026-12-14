import { prisma } from "@/lib/prisma";
import { getPageContent, savePageContent } from "@/lib/page-content";
import { BUILT_IN_COLLECTIONS, isSubcultureKey, type CollectionDef } from "@/lib/subculture-collections";

// The admin-created collections (see CollectionDef in
// subculture-collections.ts), kept as one PageContent row — a short list
// that's always read whole, so no table of its own. Built-in collections
// come from code and are never stored here.

const CUSTOM_COLLECTIONS_PAGE = "collections:custom";

interface StoredCollections {
  collections: CollectionDef[];
}

function sanitize(raw: unknown): CollectionDef[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c): c is CollectionDef => !!c && typeof c === "object" && typeof c.key === "string" && typeof c.label === "string" && isSubcultureKey(c.look))
    .map((c) => ({
      key: c.key,
      look: c.look,
      label: c.label,
      shortLabel: typeof c.shortLabel === "string" && c.shortLabel ? c.shortLabel : c.label,
      emoji: typeof c.emoji === "string" ? c.emoji : "",
      custom: true,
    }));
}

export async function getCustomCollections(): Promise<CollectionDef[]> {
  const saved = await getPageContent<StoredCollections>(CUSTOM_COLLECTIONS_PAGE, { collections: [] });
  return sanitize(saved.collections);
}

export async function saveCustomCollections(collections: CollectionDef[]): Promise<void> {
  await savePageContent(CUSTOM_COLLECTIONS_PAGE, { collections: collections.map((c) => ({ ...c, custom: true })) });
}

/** Built-ins first, then admin-created ones in the order they were made. */
export async function getAllCollections(): Promise<CollectionDef[]> {
  return [...BUILT_IN_COLLECTIONS, ...(await getCustomCollections())];
}

export async function getCollectionDef(key: string): Promise<CollectionDef | null> {
  return (await getAllCollections()).find((c) => c.key === key) ?? null;
}

/** Removes everything stored under a deleted collection's key: its items,
 * its copy/images and its visibility. The products themselves stay. */
export async function deleteCollectionData(key: string): Promise<void> {
  await prisma.$transaction([
    prisma.subcultureCollectionItem.deleteMany({ where: { collection: key } }),
    prisma.pageContent.deleteMany({ where: { page: `collection:${key}` } }),
    prisma.pageVisibility.deleteMany({ where: { key } }),
  ]);
}
