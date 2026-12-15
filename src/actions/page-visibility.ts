"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { SITE_CONFIG_TAG } from "@/lib/site-config-cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { PAGE_VISIBILITY_KEYS, type PageVisibilityKey, type PageVisibilityState } from "@/lib/page-visibility";
import { getCollectionDef } from "@/lib/collections";
import { getSubcultureContent } from "@/lib/subculture-content";
import type { ActionResult } from "./auth";

const STATES: PageVisibilityState[] = ["HIDDEN", "COMING_SOON", "LIVE"];

export async function setPageVisibility(key: PageVisibilityKey | string, state: PageVisibilityState): Promise<ActionResult> {
  await requireAdmin();
  const collection = await getCollectionDef(key);
  if (!collection && !(PAGE_VISIBILITY_KEYS as readonly string[]).includes(key)) return { ok: false, error: "Unknown page." };
  if (!STATES.includes(state)) return { ok: false, error: "Invalid state." };

  await prisma.pageVisibility.upsert({
    where: { key },
    update: { state },
    create: { key, state },
  });
  // The root layout caches page visibilities (see lib/site-config-cache.ts).
  revalidateTag(SITE_CONFIG_TAG, { expire: 0 });
  // A collection going live or hidden adds it to or drops it from the home page.
  revalidateTag("home-collections", { expire: 0 });

  // Every route this could plausibly affect — cheap to over-revalidate a
  // handful of paths versus wiring a key-to-path map for so few entries.
  revalidatePath("/", "layout");
  revalidatePath("/promotions");
  revalidatePath("/auction");
  revalidatePath("/admin/promotions");
  revalidatePath("/admin/alt-collections");
  revalidatePath("/sitemap.xml");
  // A subculture collection's public path is its current, admin-editable
  // urlSlug, not this PageVisibility key — see SubcultureContent.urlSlug.
  if (collection) {
    const content = await getSubcultureContent(key);
    revalidatePath(`/collections/${content.urlSlug}`);
  }
  return { ok: true };
}
