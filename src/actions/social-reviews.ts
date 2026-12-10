"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireStaffArea, requireMarketAccess } from "@/lib/rbac";
import { saveUploadedMedia, deleteUploadedFile } from "@/lib/media";
import { normalizeSocialUrl } from "@/lib/social-shared";
import { SOCIAL_REVIEWS_TAG } from "@/lib/social-reviews";
import { isSocialReviewPlatform, type SocialReviewPlatform } from "@/lib/social-reviews-shared";
import type { ActionResult } from "./auth";

// Social reviews are store content (the Content area, like Social Profiles),
// checked against the store the review belongs to — never one from the form
// on an edit. As with profiles, deleting is for admins; staff can hide.

const MAX_NAME = 120;
const MAX_HANDLE = 80;
const MAX_BODY = 3000;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function revalidateSocialReviews() {
  revalidateTag(SOCIAL_REVIEWS_TAG, { expire: 0 });
  revalidatePath("/admin/content/social-reviews");
  // The home pages and any product page a review is tied to.
  revalidatePath("/", "layout");
}

interface ReviewFields {
  platform: SocialReviewPlatform;
  authorName: string;
  authorHandle: string | null;
  body: string;
  rating: number | null;
  postUrl: string | null;
  postedAt: Date | null;
  gemstoneId: string | null;
  jewelryId: string | null;
}

/** The form's fields, checked. `item` is "g:<id>", "j:<id>" or blank, and
 * must be a gem or piece of the review's own store. */
async function readFields(formData: FormData, market: string): Promise<{ ok: true; data: ReviewFields } | { ok: false; error: string }> {
  const platform = text(formData, "platform");
  if (!isSocialReviewPlatform(platform)) return { ok: false, error: "Pick where the review was posted." };

  const authorName = text(formData, "authorName").slice(0, MAX_NAME);
  if (!authorName) return { ok: false, error: "Enter the name of the person who wrote it." };
  const authorHandle = text(formData, "authorHandle").replace(/^@+/, "").slice(0, MAX_HANDLE) || null;

  const body = text(formData, "body");
  if (!body) return { ok: false, error: "Enter what they wrote." };
  if (body.length > MAX_BODY) return { ok: false, error: `Keep the text under ${MAX_BODY} characters.` };

  const ratingText = text(formData, "rating");
  const rating = ratingText ? Number(ratingText) : null;
  if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return { ok: false, error: "Stars must be 1 to 5, or none." };

  const postUrlText = text(formData, "postUrl");
  const postUrl = postUrlText ? normalizeSocialUrl(postUrlText) : null;
  if (postUrlText && !postUrl) return { ok: false, error: "The link to the post doesn't look like a web address." };

  const postedText = text(formData, "postedAt");
  const postedAt = postedText ? new Date(`${postedText}T12:00:00Z`) : null;
  if (postedAt && Number.isNaN(postedAt.getTime())) return { ok: false, error: "That date isn't valid." };

  let gemstoneId: string | null = null;
  let jewelryId: string | null = null;
  const item = text(formData, "item");
  if (item) {
    const [kind, id] = [item.slice(0, 2), item.slice(2)];
    const found =
      kind === "g:"
        ? await prisma.gemstone.findUnique({ where: { id }, select: { market: true } })
        : kind === "j:"
          ? await prisma.jewelryPiece.findUnique({ where: { id }, select: { market: true } })
          : null;
    if (!found || found.market !== market) return { ok: false, error: "That product isn't in this store." };
    if (kind === "g:") gemstoneId = id;
    else jewelryId = id;
  }

  return { ok: true, data: { platform, authorName, authorHandle, body, rating, postUrl, postedAt, gemstoneId, jewelryId } };
}

/** Saves an uploaded screenshot, if one was picked. */
async function readScreenshot(formData: FormData): Promise<{ ok: true; url: string | null } | { ok: false; error: string }> {
  const file = formData.get("screenshot");
  if (!(file instanceof File) || file.size === 0) return { ok: true, url: null };
  if (!file.type.startsWith("image/")) return { ok: false, error: "The screenshot must be an image (JPEG, PNG or WEBP)." };
  try {
    const saved = await saveUploadedMedia(file);
    if (saved.type !== "IMAGE") {
      await deleteUploadedFile(saved.url).catch(() => {});
      return { ok: false, error: "The screenshot must be an image (JPEG, PNG or WEBP)." };
    }
    return { ok: true, url: saved.url };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Screenshot upload failed." };
  }
}

async function loadReview(id: string) {
  const user = await requireStaffArea("content");
  const review = await prisma.socialReview.findUnique({ where: { id } });
  if (!review) return { ok: false as const, error: "Review not found." };
  await requireMarketAccess(user, review.market);
  return { ok: true as const, review };
}

export async function createSocialReview(formData: FormData): Promise<ActionResult> {
  const user = await requireStaffArea("content");
  const market = text(formData, "market");
  if (market !== "intl" && market !== "lk") return { ok: false, error: "Pick a store." };
  await requireMarketAccess(user, market);

  const fields = await readFields(formData, market);
  if (!fields.ok) return fields;
  const screenshot = await readScreenshot(formData);
  if (!screenshot.ok) return screenshot;

  // New ones go first.
  const first = await prisma.socialReview.aggregate({ where: { market }, _min: { sortOrder: true } });
  try {
    await prisma.socialReview.create({
      data: { market, ...fields.data, screenshotUrl: screenshot.url, sortOrder: (first._min.sortOrder ?? 1) - 1 },
    });
  } catch (err) {
    if (screenshot.url) await deleteUploadedFile(screenshot.url).catch(() => {});
    throw err;
  }
  revalidateSocialReviews();
  return { ok: true };
}

export async function updateSocialReview(id: string, formData: FormData): Promise<ActionResult> {
  const found = await loadReview(id);
  if (!found.ok) return found;
  const { review } = found;

  const fields = await readFields(formData, review.market);
  if (!fields.ok) return fields;
  const screenshot = await readScreenshot(formData);
  if (!screenshot.ok) return screenshot;
  const removeScreenshot = text(formData, "removeScreenshot") === "true";
  const screenshotUrl = screenshot.url ?? (removeScreenshot ? null : review.screenshotUrl);

  await prisma.socialReview.update({ where: { id }, data: { ...fields.data, screenshotUrl } });
  if (review.screenshotUrl && review.screenshotUrl !== screenshotUrl) await deleteUploadedFile(review.screenshotUrl).catch(() => {});
  revalidateSocialReviews();
  return { ok: true };
}

export async function setSocialReviewActive(id: string, active: boolean): Promise<ActionResult> {
  const found = await loadReview(id);
  if (!found.ok) return found;
  await prisma.socialReview.update({ where: { id }, data: { active } });
  revalidateSocialReviews();
  return { ok: true };
}

/** Moves a review one place up (-1) or down (1) in its store's list. */
export async function moveSocialReview(id: string, direction: -1 | 1): Promise<ActionResult> {
  const found = await loadReview(id);
  if (!found.ok) return found;
  const list = await prisma.socialReview.findMany({
    where: { market: found.review.market },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    select: { id: true },
  });
  const from = list.findIndex((r) => r.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= list.length) return { ok: true };
  const [moved] = list.splice(from, 1);
  list.splice(to, 0, moved);
  // Renumber the whole list, so equal sortOrders can't make a move do nothing.
  await prisma.$transaction(list.map((r, i) => prisma.socialReview.update({ where: { id: r.id }, data: { sortOrder: i } })));
  revalidateSocialReviews();
  return { ok: true };
}

export async function deleteSocialReview(id: string): Promise<ActionResult> {
  await requireAdmin();
  const review = await prisma.socialReview.findUnique({ where: { id } });
  if (!review) return { ok: true };
  await prisma.socialReview.delete({ where: { id } });
  if (review.screenshotUrl) await deleteUploadedFile(review.screenshotUrl).catch(() => {});
  revalidateSocialReviews();
  return { ok: true };
}
