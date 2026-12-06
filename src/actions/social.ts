"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireStaffArea, requireMarketAccess } from "@/lib/rbac";
import { saveLabLogo, deleteUploadedFile } from "@/lib/media";
import { SOCIAL_PROFILES_TAG } from "@/lib/social";
import { SOCIAL_LINK_KINDS, normalizeSocialUrl, type SocialLinkKind } from "@/lib/social-shared";
import type { ActionResult } from "./auth";

// Profiles are store content (Content area, like the Home page); a product's
// links are part of its listing (Catalog area). Both are checked against the
// store the profile/product itself belongs to, never a value from the form.

const MAX_NAME = 80;
const MAX_LABEL = 80;

function isMarket(value: unknown): value is "intl" | "lk" {
  return value === "intl" || value === "lk";
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function revalidateProfiles() {
  revalidateTag(SOCIAL_PROFILES_TAG, { expire: 0 });
  revalidatePath("/admin/content/social");
  // Product pages show the profile's name/logo beside each of their links.
  revalidatePath("/", "layout");
}

async function loadProfile(id: string) {
  const user = await requireStaffArea("content");
  const profile = await prisma.socialProfile.findUnique({ where: { id } });
  if (!profile) return { ok: false as const, error: "Profile not found." };
  await requireMarketAccess(user, profile.market);
  return { ok: true as const, profile };
}

// ---------- Profiles ----------

export async function createSocialProfile(formData: FormData): Promise<ActionResult> {
  const user = await requireStaffArea("content");
  const market = text(formData, "market");
  if (!isMarket(market)) return { ok: false, error: "Pick a store." };
  await requireMarketAccess(user, market);

  const url = normalizeSocialUrl(text(formData, "url"));
  if (!url) return { ok: false, error: "Enter the profile's web address, e.g. https://instagram.com/yourpage." };
  const name = text(formData, "name").slice(0, MAX_NAME) || null;

  const logo = formData.get("logo");
  let logoUrl: string | null = null;
  if (logo instanceof File && logo.size > 0) {
    try {
      logoUrl = (await saveLabLogo(logo)).url;
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Logo upload failed." };
    }
  }

  const last = await prisma.socialProfile.aggregate({ where: { market }, _max: { sortOrder: true } });
  try {
    await prisma.socialProfile.create({
      data: { market, name, url, logoUrl, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    });
  } catch (err) {
    if (logoUrl) await deleteUploadedFile(logoUrl).catch(() => {});
    throw err;
  }
  revalidateProfiles();
  return { ok: true };
}

export async function updateSocialProfile(id: string, formData: FormData): Promise<ActionResult> {
  const found = await loadProfile(id);
  if (!found.ok) return found;

  const url = normalizeSocialUrl(text(formData, "url"));
  if (!url) return { ok: false, error: "Enter the profile's web address, e.g. https://instagram.com/yourpage." };
  const name = text(formData, "name").slice(0, MAX_NAME) || null;

  await prisma.socialProfile.update({ where: { id }, data: { name, url } });
  revalidateProfiles();
  return { ok: true };
}

export async function setSocialProfileActive(id: string, active: boolean): Promise<ActionResult> {
  const found = await loadProfile(id);
  if (!found.ok) return found;
  await prisma.socialProfile.update({ where: { id }, data: { active } });
  revalidateProfiles();
  return { ok: true };
}

/** Moves a profile one place earlier (-1) or later (1) in its store's list. */
export async function moveSocialProfile(id: string, direction: -1 | 1): Promise<ActionResult> {
  const found = await loadProfile(id);
  if (!found.ok) return found;

  const siblings = await prisma.socialProfile.findMany({
    where: { market: found.profile.market },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  const ids = siblings.map((s) => s.id);
  const from = ids.indexOf(id);
  const to = from + direction;
  if (from === -1 || to < 0 || to >= ids.length) return { ok: true };
  [ids[from], ids[to]] = [ids[to], ids[from]];

  await prisma.$transaction(ids.map((profileId, sortOrder) => prisma.socialProfile.update({ where: { id: profileId }, data: { sortOrder } })));
  revalidateProfiles();
  return { ok: true };
}

export async function uploadSocialProfileLogo(id: string, formData: FormData): Promise<ActionResult> {
  const found = await loadProfile(id);
  if (!found.ok) return found;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "No file provided." };

  try {
    const saved = await saveLabLogo(file);
    await prisma.socialProfile.update({ where: { id }, data: { logoUrl: saved.url } });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Upload failed." };
  }
  if (found.profile.logoUrl) await deleteUploadedFile(found.profile.logoUrl).catch(() => {});
  revalidateProfiles();
  return { ok: true };
}

export async function removeSocialProfileLogo(id: string): Promise<ActionResult> {
  const found = await loadProfile(id);
  if (!found.ok) return found;
  await prisma.socialProfile.update({ where: { id }, data: { logoUrl: null } });
  if (found.profile.logoUrl) await deleteUploadedFile(found.profile.logoUrl).catch(() => {});
  revalidateProfiles();
  return { ok: true };
}

// Admin-only, like deleting a product photo: staff can hide a profile, not
// remove it.
export async function deleteSocialProfile(id: string): Promise<ActionResult> {
  await requireAdmin();
  const found = await loadProfile(id);
  if (!found.ok) return found;
  // Product links to this profile stay (profileId is set to null), shown
  // with their own hostname instead of this profile's name and logo.
  await prisma.socialProfile.delete({ where: { id } });
  if (found.profile.logoUrl) await deleteUploadedFile(found.profile.logoUrl).catch(() => {});
  revalidateProfiles();
  return { ok: true };
}

// ---------- A product's links ----------

export interface ProductSocialLinkInput {
  profileId: string | null;
  kind: string;
  label: string;
  url: string;
}

type Owner = { gemstoneId: string } | { jewelryId: string };

async function productMarket(owner: Owner): Promise<string | null> {
  const product =
    "gemstoneId" in owner
      ? await prisma.gemstone.findUnique({ where: { id: owner.gemstoneId }, select: { market: true } })
      : await prisma.jewelryPiece.findUnique({ where: { id: owner.jewelryId }, select: { market: true } });
  return product?.market ?? null;
}

/** Validates a link's fields against the product's own store. */
async function cleanLink(input: ProductSocialLinkInput, market: string) {
  const url = normalizeSocialUrl(input.url ?? "");
  if (!url) return { ok: false as const, error: "Enter the post's web address, e.g. https://instagram.com/p/…" };
  if (!SOCIAL_LINK_KINDS.includes(input.kind as SocialLinkKind)) return { ok: false as const, error: "Pick what kind of link this is." };
  let profileId: string | null = null;
  if (input.profileId) {
    const profile = await prisma.socialProfile.findUnique({ where: { id: input.profileId }, select: { market: true } });
    if (!profile || profile.market !== market) return { ok: false as const, error: "That profile isn't one of this store's." };
    profileId = input.profileId;
  }
  return {
    ok: true as const,
    data: { url, kind: input.kind as SocialLinkKind, label: (input.label ?? "").trim().slice(0, MAX_LABEL) || null, profileId },
  };
}

function revalidateProduct(owner: Owner) {
  if ("gemstoneId" in owner) {
    revalidatePath(`/admin/gems/${owner.gemstoneId}`);
    revalidatePath("/gems", "layout");
  } else {
    revalidatePath(`/admin/jewelry/${owner.jewelryId}`);
    revalidatePath("/jewelry", "layout");
  }
}

function ownerOf(link: { gemstoneId: string | null; jewelryId: string | null }): Owner | null {
  if (link.gemstoneId) return { gemstoneId: link.gemstoneId };
  if (link.jewelryId) return { jewelryId: link.jewelryId };
  return null;
}

export async function addProductSocialLink(owner: Owner, input: ProductSocialLinkInput): Promise<ActionResult> {
  const user = await requireStaffArea("catalog");
  // Exactly one owner, whatever the client sent.
  const target: Owner | null =
    "gemstoneId" in owner && owner.gemstoneId ? { gemstoneId: owner.gemstoneId } : "jewelryId" in owner && owner.jewelryId ? { jewelryId: owner.jewelryId } : null;
  if (!target) return { ok: false, error: "Missing product reference." };
  const market = await productMarket(target);
  if (!market) return { ok: false, error: "Product not found." };
  await requireMarketAccess(user, market);

  const cleaned = await cleanLink(input, market);
  if (!cleaned.ok) return cleaned;

  const last = await prisma.socialPostLink.aggregate({ where: target, _max: { sortOrder: true } });
  await prisma.socialPostLink.create({ data: { ...cleaned.data, ...target, sortOrder: (last._max.sortOrder ?? -1) + 1 } });
  revalidateProduct(target);
  return { ok: true };
}

export async function updateProductSocialLink(id: string, input: ProductSocialLinkInput): Promise<ActionResult> {
  const user = await requireStaffArea("catalog");
  const link = await prisma.socialPostLink.findUnique({ where: { id }, select: { gemstoneId: true, jewelryId: true } });
  const owner = link && ownerOf(link);
  if (!owner) return { ok: false, error: "Link not found." };
  const market = await productMarket(owner);
  if (!market) return { ok: false, error: "Product not found." };
  await requireMarketAccess(user, market);

  const cleaned = await cleanLink(input, market);
  if (!cleaned.ok) return cleaned;

  await prisma.socialPostLink.update({ where: { id }, data: cleaned.data });
  revalidateProduct(owner);
  return { ok: true };
}

// Admin-only, the same as deleting a product photo: staff can fix a link,
// not remove it.
export async function deleteProductSocialLink(id: string): Promise<ActionResult> {
  await requireAdmin();
  const link = await prisma.socialPostLink.findUnique({ where: { id }, select: { gemstoneId: true, jewelryId: true } });
  const owner = link && ownerOf(link);
  if (!owner) return { ok: false, error: "Link not found." };
  await prisma.socialPostLink.delete({ where: { id } });
  revalidateProduct(owner);
  return { ok: true };
}
