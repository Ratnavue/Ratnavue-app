"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import {
  createSocialReview,
  updateSocialReview,
  setSocialReviewActive,
  moveSocialReview,
  deleteSocialReview,
} from "@/actions/social-reviews";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Input, Label, Textarea, Select, FieldError, FieldHint } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { SocialReviewCard } from "@/components/social/SocialReviewCard";
import {
  SOCIAL_REVIEW_PLATFORMS,
  SOCIAL_REVIEW_PLATFORM_LABELS,
  platformFromUrl,
  type PublicSocialReview,
  type SocialReviewPlatform,
} from "@/lib/social-reviews-shared";
import type { Market } from "@/lib/market-shared";
import type { ActionResult } from "@/actions/auth";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { cn } from "@/lib/utils";

export interface AdminSocialReview {
  id: string;
  platform: SocialReviewPlatform;
  authorName: string;
  authorHandle: string | null;
  body: string;
  rating: number | null;
  postUrl: string | null;
  screenshotUrl: string | null;
  /** YYYY-MM-DD, or "". */
  postedAt: string;
  active: boolean;
  /** "g:<id>", "j:<id>" or "". */
  item: string;
  itemLabel: string | null;
}

export interface ProductOption {
  value: string;
  label: string;
  group: "Gemstones" | "Jewelry";
}

const FILE_INPUT =
  "block w-full text-sm text-charcoal/70 file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-gold file:px-4 file:py-2 file:text-xs file:font-medium file:tracking-wide file:text-night file:transition-colors hover:file:bg-gold-soft";

const VIEW_ON = "View on {platform}";

function toPublic(r: AdminSocialReview): PublicSocialReview {
  return { ...r, postedAt: r.postedAt ? new Date(`${r.postedAt}T12:00:00Z`) : null };
}

export function SocialReviewsManager({
  market,
  reviews,
  products,
  canDelete,
}: {
  market: Market;
  reviews: AdminSocialReview[];
  products: ProductOption[];
  canDelete: boolean;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <div>
      <Button type="button" variant="gold" onClick={() => setAdding(true)}>Add a Review</Button>
      {adding && (
        <ReviewFormModal
          title={`Add a review to the ${market === "lk" ? "Sri Lanka" : "International"} store`}
          products={products}
          onClose={() => setAdding(false)}
          submitLabel="Add Review"
          onSubmit={(formData) => {
            formData.set("market", market);
            return createSocialReview(formData);
          }}
        />
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {reviews.map((review, i) => (
          <ReviewRow key={review.id} review={review} products={products} isFirst={i === 0} isLast={i === reviews.length - 1} canDelete={canDelete} />
        ))}
      </div>
      {reviews.length === 0 && (
        <p className="rounded-xl border border-dashed border-border-subtle bg-surface px-4 py-10 text-center text-sm text-charcoal/50">
          No reviews yet for this store. Add the first one above.
        </p>
      )}
    </div>
  );
}

function ReviewRow({ review, products, isFirst, isLast, canDelete }: { review: AdminSocialReview; products: ProductOption[]; isFirst: boolean; isLast: boolean; canDelete: boolean }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();

  function run(action: () => Promise<ActionResult>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  async function handleDelete() {
    if (await confirm(`Delete ${review.authorName}'s review? This can't be undone — hide it instead to keep it.`, { confirmLabel: "Delete", danger: true })) {
      run(() => deleteSocialReview(review.id));
    }
  }

  const iconButton = "rounded p-1.5 text-charcoal/55 hover:bg-charcoal/10 hover:text-charcoal disabled:opacity-25";
  return (
    <div className="flex flex-col">
      <div className="mb-2 flex flex-wrap items-center gap-1">
        <button type="button" aria-label="Move earlier" title="Move earlier" disabled={isFirst || pending} onClick={() => run(() => moveSocialReview(review.id, -1))} className={iconButton}>
          <ArrowUp size={15} />
        </button>
        <button type="button" aria-label="Move later" title="Move later" disabled={isLast || pending} onClick={() => run(() => moveSocialReview(review.id, 1))} className={iconButton}>
          <ArrowDown size={15} />
        </button>
        <button type="button" disabled={pending} onClick={() => run(() => setSocialReviewActive(review.id, !review.active))} className={cn(iconButton, "inline-flex items-center gap-1 text-xs")}>
          {review.active ? <><Eye size={15} /> Shown</> : <><EyeOff size={15} /> Hidden</>}
        </button>
        <button type="button" disabled={pending} onClick={() => setEditing(true)} className={cn(iconButton, "inline-flex items-center gap-1 text-xs")}>
          <Pencil size={14} /> Edit
        </button>
        {canDelete && (
          <button type="button" aria-label="Delete" title="Delete" disabled={pending} onClick={handleDelete} className={cn(iconButton, "ml-auto hover:text-red-700")}>
            <Trash2 size={15} />
          </button>
        )}
      </div>
      <div className={cn("flex-1", !review.active && "opacity-50")}>
        <SocialReviewCard review={toPublic(review)} viewOnLabel={VIEW_ON} />
      </div>
      {review.itemLabel && <p className="mt-1.5 truncate text-xs text-charcoal/60">Also on the page of {review.itemLabel}</p>}
      <FieldError>{error ?? undefined}</FieldError>
      {editing && (
        <ReviewFormModal
          title={`Edit ${review.authorName}'s review`}
          initial={review}
          products={products}
          submitLabel="Save"
          onClose={() => setEditing(false)}
          onSubmit={(formData) => updateSocialReview(review.id, formData)}
        />
      )}
    </div>
  );
}

function ReviewFormModal({
  title,
  initial,
  products,
  submitLabel,
  onClose,
  onSubmit,
}: {
  title: string;
  initial?: AdminSocialReview;
  products: ProductOption[];
  submitLabel: string;
  onClose: () => void;
  onSubmit: (formData: FormData) => Promise<ActionResult>;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();
  const [platform, setPlatform] = useState<SocialReviewPlatform>(initial?.platform ?? "FACEBOOK");
  const [item, setItem] = useState(initial?.item ?? "");
  const [removeScreenshot, setRemoveScreenshot] = useState(false);
  const [pickedShot, setPickedShot] = useState<string | null>(null);
  const [fields, setFields] = useState(() => ({
    authorName: initial?.authorName ?? "",
    authorHandle: initial?.authorHandle ?? "",
    body: initial?.body ?? "",
    rating: initial?.rating ? String(initial.rating) : "",
    postUrl: initial?.postUrl ?? "",
    postedAt: initial?.postedAt ?? "",
  }));

  useEffect(() => () => {
    if (pickedShot) URL.revokeObjectURL(pickedShot);
  }, [pickedShot]);

  function readForm() {
    const form = formRef.current;
    if (!form) return;
    const fd = new FormData(form);
    const get = (k: string) => String(fd.get(k) ?? "");
    setFields({ authorName: get("authorName"), authorHandle: get("authorHandle"), body: get("body"), rating: get("rating"), postUrl: get("postUrl"), postedAt: get("postedAt") });
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    formData.set("platform", platform);
    formData.set("item", item);
    if (removeScreenshot) formData.set("removeScreenshot", "true");
    setError(null);
    startTransition(async () => {
      const result = await onSubmit(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onClose();
      router.refresh();
    });
  }

  const handle = fields.authorHandle.trim().replace(/^@+/, "");
  const preview: PublicSocialReview = {
    id: "preview",
    platform,
    authorName: fields.authorName.trim() || "Customer name",
    authorHandle: handle || null,
    body: fields.body.trim() || "What they wrote shows here.",
    rating: fields.rating ? Number(fields.rating) : null,
    postUrl: fields.postUrl.trim() || null,
    screenshotUrl: pickedShot ?? (removeScreenshot ? null : (initial?.screenshotUrl ?? null)),
    postedAt: fields.postedAt ? new Date(`${fields.postedAt}T12:00:00Z`) : null,
  };

  return (
    <Modal open onClose={onClose} title={title} className="max-w-4xl">
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_17rem]">
        <form ref={formRef} onSubmit={handleSubmit} onChange={readForm} className="grid gap-4">
          <div>
            <Label htmlFor="sr-postUrl">Link to the post or comment</Label>
            <Input
              id="sr-postUrl"
              name="postUrl"
              defaultValue={initial?.postUrl ?? ""}
              placeholder="https://www.facebook.com/… or https://www.instagram.com/p/…"
              onBlur={(e) => {
                const found = platformFromUrl(e.target.value.trim());
                if (found) setPlatform(found);
              }}
            />
            <FieldHint>On Facebook or Instagram, use &ldquo;Copy link&rdquo; on the post or comment. Pasting it picks the site below.</FieldHint>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="sr-platform">Posted on</Label>
              <Select id="sr-platform" value={platform} onChange={(e) => setPlatform(e.target.value as SocialReviewPlatform)}>
                {SOCIAL_REVIEW_PLATFORMS.map((p) => (
                  <option key={p} value={p}>{SOCIAL_REVIEW_PLATFORM_LABELS[p]}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="sr-postedAt">Date posted (optional)</Label>
              <Input id="sr-postedAt" name="postedAt" type="date" defaultValue={initial?.postedAt ?? ""} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="sr-authorName">Their name</Label>
              <Input id="sr-authorName" name="authorName" required maxLength={120} defaultValue={initial?.authorName ?? ""} placeholder="E.g. Nadia P." />
            </div>
            <div>
              <Label htmlFor="sr-authorHandle">Username (optional)</Label>
              <Input id="sr-authorHandle" name="authorHandle" maxLength={80} defaultValue={initial?.authorHandle ?? ""} placeholder="@username" />
            </div>
          </div>
          <div>
            <Label htmlFor="sr-body">What they wrote</Label>
            <Textarea id="sr-body" name="body" required rows={5} maxLength={3000} defaultValue={initial?.body ?? ""} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="sr-rating">Stars (optional)</Label>
              <select
                id="sr-rating"
                name="rating"
                defaultValue={initial?.rating ? String(initial.rating) : ""}
                className="w-full rounded-md border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-charcoal focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/50"
              >
                <option value="">No stars — a comment</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{"★".repeat(n)} {n}</option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="sr-item">About a product? (optional)</Label>
              <Select id="sr-item" value={item} onChange={(e) => setItem(e.target.value)} placeholder="Search by name or number">
                <option value="">Not about one product</option>
                <optgroup label="Gemstones">
                  {products.filter((p) => p.group === "Gemstones").map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </optgroup>
                <optgroup label="Jewelry">
                  {products.filter((p) => p.group === "Jewelry").map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </optgroup>
              </Select>
              <FieldHint>It will show on that product&apos;s page too.</FieldHint>
            </div>
          </div>
          <div>
            <Label htmlFor="sr-screenshot">Screenshot (optional)</Label>
            <input
              id="sr-screenshot"
              name="screenshot"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className={FILE_INPUT}
              onChange={(e) => {
                const file = e.target.files?.[0];
                setPickedShot(file ? URL.createObjectURL(file) : null);
              }}
            />
            {initial?.screenshotUrl && !pickedShot && (
              <label className="mt-2 flex items-center gap-2 text-xs text-charcoal/70">
                <input type="checkbox" checked={removeScreenshot} onChange={(e) => setRemoveScreenshot(e.target.checked)} className="accent-gold" />
                Remove the current screenshot
              </label>
            )}
            <FieldHint>A picture of the post, as proof it&apos;s real. Crop out anything private.</FieldHint>
          </div>
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? "Saving..." : submitLabel}</Button>
          </div>
        </form>
        <div className="md:sticky md:top-0 md:self-start">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-charcoal/65">
            <Eye size={13} aria-hidden /> How it will look
          </p>
          <div className="rounded-xl bg-ivory p-3">
            <SocialReviewCard review={preview} viewOnLabel={VIEW_ON} />
          </div>
        </div>
      </div>
    </Modal>
  );
}
