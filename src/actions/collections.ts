"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/rbac";
import { SITE_CONFIG_TAG } from "@/lib/site-config-cache";
import { deleteCollectionData, getAllCollections, getCustomCollections, saveCustomCollections } from "@/lib/collections";
import { getAllSubcultureContent, saveSubcultureContent, defaultContentFor, slugify, SLUG_PATTERN } from "@/lib/subculture-content";
import { SUBCULTURE_KEYS, type CollectionDef } from "@/lib/subculture-collections";
import type { ActionResult } from "./auth";

const MAX_CUSTOM_COLLECTIONS = 50;

const detailsSchema = z.object({
  label: z.string().trim().min(1, "Give the collection a name.").max(80, "Keep the name under 80 characters."),
  shortLabel: z.string().trim().max(40, "Keep the short name under 40 characters."),
  emoji: z.string().trim().max(8, "Use a single emoji."),
  look: z.enum(SUBCULTURE_KEYS, { message: "Pick a look." }),
});

function revalidateCollections(slugs: string[]) {
  for (const slug of slugs) revalidatePath(`/collections/${slug}`);
  revalidatePath("/admin/alt-collections");
  revalidatePath("/sitemap.xml");
  revalidateTag(SITE_CONFIG_TAG, { expire: 0 });
  revalidateTag("home-collections", { expire: 0 });
}

/** Creates a collection. It starts Hidden with no items, so nothing shows
 * publicly until an admin adds items and switches it Live. */
export async function createCollection(input: { label: string; shortLabel: string; emoji: string; look: string }): Promise<ActionResult & { key?: string }> {
  await requireAdmin();
  const parsed = detailsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid collection." };
  const { label, shortLabel, emoji, look } = parsed.data;

  const custom = await getCustomCollections();
  if (custom.length >= MAX_CUSTOM_COLLECTIONS) return { ok: false, error: `You can have up to ${MAX_CUSTOM_COLLECTIONS} collections of your own.` };

  // A URL slug from the name, made unique against every existing collection.
  const defs = await getAllCollections();
  const all = await getAllSubcultureContent(defs);
  const taken = new Set(defs.map((d) => all[d.key].urlSlug));
  const base = slugify(label) || "collection";
  if (!SLUG_PATTERN.test(base)) return { ok: false, error: "Use letters or numbers in the name." };
  let urlSlug = base;
  for (let n = 2; taken.has(urlSlug); n++) urlSlug = `${base}-${n}`;

  const def: CollectionDef = { key: `c-${randomBytes(5).toString("hex")}`, look, label, shortLabel: shortLabel || label, emoji, custom: true };
  await saveCustomCollections([...custom, def]);
  await saveSubcultureContent(def.key, defaultContentFor(def, urlSlug));

  revalidateCollections([urlSlug]);
  return { ok: true, key: def.key };
}

/** Renames or restyles an admin-created collection. Built-ins are fixed in code. */
export async function updateCollection(key: string, input: { label: string; shortLabel: string; emoji: string; look: string }): Promise<ActionResult> {
  await requireAdmin();
  const parsed = detailsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid collection." };

  const custom = await getCustomCollections();
  const index = custom.findIndex((c) => c.key === key);
  if (index === -1) return { ok: false, error: "Only collections you created can be edited here." };

  const { label, shortLabel, emoji, look } = parsed.data;
  const next = [...custom];
  next[index] = { ...custom[index], label, shortLabel: shortLabel || label, emoji, look };
  await saveCustomCollections(next);

  const all = await getAllSubcultureContent(next);
  revalidateCollections([all[key].urlSlug]);
  return { ok: true };
}

/** Deletes an admin-created collection: its page, copy, images and item
 * list. The gems and jewelry in it are not touched. */
export async function deleteCollection(key: string): Promise<ActionResult> {
  await requireAdmin();
  const custom = await getCustomCollections();
  const def = custom.find((c) => c.key === key);
  if (!def) return { ok: false, error: "Only collections you created can be deleted." };

  const all = await getAllSubcultureContent([def]);
  await saveCustomCollections(custom.filter((c) => c.key !== key));
  await deleteCollectionData(key);

  revalidateCollections([all[key].urlSlug]);
  return { ok: true };
}
