"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { updateSubcultureText, updateSubcultureSlug, setCollectionShowOnHome } from "@/actions/subculture-content";
import { createCollection, updateCollection, deleteCollection } from "@/actions/collections";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Input, Textarea, Label, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { PageVisibilityControl } from "@/components/admin/PageVisibilityControl";
import { SubcultureImageField } from "@/components/admin/SubcultureImageField";
import { SubcultureGalleryManager } from "@/components/admin/SubcultureGalleryManager";
import { SubcultureItemsManager } from "@/components/admin/SubcultureItemsManager";
import type { CollectionDef } from "@/lib/subculture-collections";
import type { SubcultureContent } from "@/lib/subculture-content";
import type { PageVisibilityState } from "@/lib/page-visibility";
import { cn } from "@/lib/utils";
import { useBusyState } from "@/lib/hooks/useBusy";
import { RichTextarea } from "@/components/ui/RichTextarea";

interface Option {
  id: string;
  name: string;
  specs: string;
}

interface CollectionItemRow {
  id: string;
  label: string;
  featured: boolean;
}

interface LookOption {
  key: string;
  label: string;
  emoji: string;
}

const NEW_TAB = "__new__";

// Top-level admin editor for every collection, built-in and admin-created —
// mirrors SeasonalContentForm.tsx's tab shape (one theme = one tab, each
// its own independently-saved forms so switching tabs never loses an
// unsaved edit), extended with the richer per-collection image slots and
// gallery fields this feature needs.
export function SubcultureContentForm({
  collections,
  looks,
  contentByCollection,
  visibilityByCollection,
  gemstones,
  jewelry,
  itemsByCollection,
}: {
  collections: CollectionDef[];
  looks: LookOption[];
  contentByCollection: Record<string, SubcultureContent>;
  visibilityByCollection: Record<string, PageVisibilityState>;
  gemstones: Option[];
  jewelry: Option[];
  itemsByCollection: Record<string, CollectionItemRow[]>;
}) {
  const [selected, setTab] = useState<string>(collections[0]?.key ?? NEW_TAB);
  // A tab whose collection was just deleted falls back to the first one.
  const tab = selected === NEW_TAB || collections.some((c) => c.key === selected) ? selected : (collections[0]?.key ?? NEW_TAB);
  const def = collections.find((c) => c.key === tab);

  const tabs = (
    <div className="flex flex-wrap gap-2">
      {collections.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={() => setTab(c.key)}
          className={cn(
            "rounded-full border px-4 py-2 text-sm transition-colors",
            tab === c.key ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/70 hover:border-charcoal/40",
          )}
        >
          {c.emoji} {c.shortLabel}
          {(itemsByCollection[c.key]?.length ?? 0) === 0 && <span className="ml-1.5 text-xs opacity-60">(empty)</span>}
        </button>
      ))}
      <button
        type="button"
        onClick={() => setTab(NEW_TAB)}
        className={cn(
          "rounded-full border border-dashed px-4 py-2 text-sm transition-colors",
          tab === NEW_TAB ? "border-charcoal bg-night text-cream" : "border-gold text-gold hover:border-charcoal/40",
        )}
      >
        + New collection
      </button>
    </div>
  );

  if (tab === NEW_TAB || !def) {
    return (
      <div>
        {tabs}
        <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
          <p className="font-serif text-lg text-charcoal">New collection</p>
          <p className="mt-1 text-sm text-charcoal/60">
            It starts Hidden and empty. Add items and copy, then switch it Live — it only shows on a store once it has
            a published item there.
          </p>
          <div className="mt-4">
            <CollectionDetailsForm looks={looks} onCreated={(key) => setTab(key)} />
          </div>
        </div>
      </div>
    );
  }

  const content = contentByCollection[tab];
  const lookLabel = looks.find((l) => l.key === def.look)?.label ?? def.look;

  return (
    <div>
      {tabs}

      <div className="mt-4 flex items-center justify-between">
        <p className="text-xs text-charcoal/50">Never linked from the main site — reachable only by direct URL.</p>
        <Link href={`/collections/${content.urlSlug}`} target="_blank" className="text-sm text-gold underline">
          View live page ↗
        </Link>
      </div>

      {def.custom && (
        <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
          <p className="font-serif text-lg text-charcoal">Collection details</p>
          <div className="mt-4">
            <CollectionDetailsForm key={tab} looks={looks} existing={def} onDeleted={() => setTab(collections[0]?.key ?? NEW_TAB)} />
          </div>
        </div>
      )}

      <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <SubcultureSlugForm key={tab} collection={tab} initialSlug={content.urlSlug} />
      </div>

      <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <PageVisibilityControl key={tab} pageKey={tab} currentState={visibilityByCollection[tab]} />
        <ShowOnHomeToggle key={`home-${tab}`} collection={tab} initial={content.showOnHome} />
      </div>

      <div className="mt-8 border-t border-border-subtle pt-8">
        <p className="font-serif text-lg text-charcoal">Copy</p>
        <div className="mt-4">
          <SubcultureTextForm key={tab} collection={tab} initial={content} />
        </div>
      </div>

      <div className="mt-10 border-t border-border-subtle pt-8">
        <p className="font-serif text-lg text-charcoal">Hero &amp; Background Images</p>
        <p className="mt-1 text-sm text-charcoal/60">
          Empty slots fall back to the {lookLabel} look&apos;s themed gradient and decorative motif — real editorial
          photography can be added any time.
        </p>
        <div key={tab} className="mt-4 grid gap-6 sm:grid-cols-2">
          <SubcultureImageField collection={tab} field="heroImage" label="Hero Image (desktop)" currentSrc={content.heroImage} aspect="aspect-[16/9]" />
          <SubcultureImageField collection={tab} field="heroImageMobile" label="Hero Image (mobile crop)" currentSrc={content.heroImageMobile} aspect="aspect-[9/16]" />
          <SubcultureImageField collection={tab} field="backgroundImage" label="Background Image" currentSrc={content.backgroundImage} aspect="aspect-[16/9]" />
          <SubcultureImageField collection={tab} field="ogImage" label="Social Share (OG) Image" currentSrc={content.ogImage} aspect="aspect-[1200/630]" />
        </div>
      </div>

      <div className="mt-10 border-t border-border-subtle pt-8">
        <p className="font-serif text-lg text-charcoal">Banner Images</p>
        <div key={`banners-${tab}`} className="mt-4">
          <SubcultureGalleryManager collection={tab} field="bannerImages" images={content.bannerImages} />
        </div>
      </div>

      <div className="mt-10 border-t border-border-subtle pt-8">
        <p className="font-serif text-lg text-charcoal">Lifestyle Gallery</p>
        <div key={`lifestyle-${tab}`} className="mt-4">
          <SubcultureGalleryManager collection={tab} field="lifestyleImages" images={content.lifestyleImages} />
        </div>
      </div>

      <div className="mt-10 border-t border-border-subtle pt-8">
        <p className="font-serif text-lg text-charcoal">{def.label} Products</p>
        <p className="mt-1 text-sm text-charcoal/60">
          Assign existing gemstones and jewelry to this collection — a single item can belong to several
          collections at once. Featured items get a badge on the public page.
        </p>
        <div className="mt-4">
          <SubcultureItemsManager key={tab} collection={tab} gemstones={gemstones} jewelry={jewelry} items={itemsByCollection[tab]} />
        </div>
      </div>
    </div>
  );
}

/** Whether this collection is listed in the home page's "Shop by collection" row. */
function ShowOnHomeToggle({ collection, initial }: { collection: string; initial: boolean }) {
  const router = useRouter();
  const [checked, setChecked] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useBusyState(false);

  async function toggle(next: boolean) {
    setChecked(next);
    setError(null);
    setPending(true);
    try {
      const result = await setCollectionShowOnHome(collection, next);
      if (!result.ok) {
        setChecked(!next);
        setError(result.error);
      } else router.refresh();
    } catch {
      setChecked(!next);
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-4 border-t border-border-subtle pt-4">
      <label className="flex items-center gap-2 text-sm text-charcoal/80">
        <input type="checkbox" checked={checked} disabled={pending} onChange={(e) => toggle(e.target.checked)} className="accent-gold" />
        Show on the home page
      </label>
      <p className="mt-1 text-xs text-charcoal/50">
        Listed in the home page&apos;s &ldquo;Shop by collection&rdquo; row while it&apos;s Live and has items on that store.
      </p>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}

// Renaming takes effect immediately (the route resolves whatever's
// currently saved on every request — see resolveBySlug in
// collections/[slug]/page.tsx), but the old URL simply stops working;
// nothing redirects it forward, so this warns before saving.
function SubcultureSlugForm({ collection, initialSlug }: { collection: string; initialSlug: string }) {
  const router = useRouter();
  const [slug, setSlug] = useState(initialSlug);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useBusyState(false);
  const confirm = useConfirm();

  async function handleSubmit() {
    setError(null);
    setSaved(false);
    if (
      slug !== initialSlug &&
      !(await confirm(`Change the live URL from /collections/${initialSlug} to /collections/${slug}? The old link will stop working immediately.`))
    ) {
      return;
    }
    setPending(true);
    try {
      const result = await updateSubcultureSlug(collection, slug);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <Label htmlFor="urlSlug">URL Slug</Label>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-charcoal/50">/collections/</span>
        <Input id="urlSlug" value={slug} onChange={(e) => setSlug(e.target.value)} className="w-64" />
        <Button type="button" variant="outline" size="sm" disabled={pending || slug === initialSlug} onClick={handleSubmit}>
          {pending ? "Saving..." : "Save Slug"}
        </Button>
        {saved && !error && <span className="text-sm text-green-700">Saved.</span>}
      </div>
      <p className="mt-1.5 text-xs text-charcoal/50">
        Lowercase letters, numbers, and hyphens only. Changing this updates the live page immediately — the old URL
        stops working right away, nothing forwards it.
      </p>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}

function SubcultureTextForm({ collection, initial }: { collection: string; initial: SubcultureContent }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useBusyState(false);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setSaved(false);
    setPending(true);
    const result = await updateSubcultureText(collection, formData);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <form action={handleSubmit} className="max-w-2xl space-y-4">
      <div>
        <Label htmlFor="heroKicker">Hero Kicker</Label>
        <Input id="heroKicker" name="heroKicker" defaultValue={initial.heroKicker} />
      </div>
      <div>
        <Label htmlFor="heroHeading">Hero Heading</Label>
        <Input id="heroHeading" name="heroHeading" defaultValue={initial.heroHeading} />
      </div>
      <div>
        <Label htmlFor="heroSubtext">Hero Subtext</Label>
        <RichTextarea id="heroSubtext" name="heroSubtext" defaultValue={initial.heroSubtext} />
      </div>
      <div>
        <Label htmlFor="heroCtaLabel">Hero Button Label</Label>
        <Input id="heroCtaLabel" name="heroCtaLabel" defaultValue={initial.heroCtaLabel} className="w-56" />
      </div>
      <div>
        <Label htmlFor="introKicker">Story Kicker</Label>
        <Input id="introKicker" name="introKicker" defaultValue={initial.introKicker} />
      </div>
      <div>
        <Label htmlFor="introHeading">Story Heading</Label>
        <Input id="introHeading" name="introHeading" defaultValue={initial.introHeading} />
      </div>
      <div>
        <Label htmlFor="introBody">Story Body</Label>
        <RichTextarea id="introBody" name="introBody" defaultValue={initial.introBody} className="min-h-40" />
      </div>
      <div>
        <Label htmlFor="crossLinkBlurb">Cross-Collection Footer Heading</Label>
        <Input id="crossLinkBlurb" name="crossLinkBlurb" defaultValue={initial.crossLinkBlurb} />
      </div>
      <div>
        <Label htmlFor="seoTitle">SEO Title</Label>
        <Input id="seoTitle" name="seoTitle" defaultValue={initial.seoTitle} />
      </div>
      <div>
        <Label htmlFor="seoDescription">SEO Description</Label>
        <Textarea id="seoDescription" name="seoDescription" defaultValue={initial.seoDescription} />
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="gold" size="sm" disabled={pending}>
          {pending ? "Saving..." : "Save"}
        </Button>
        {saved && !error && <span className="text-sm text-green-700">Saved.</span>}
      </div>
      <FieldError>{error ?? undefined}</FieldError>
    </form>
  );
}

// Name, short name, emoji and look of an admin-created collection — creates
// one when `existing` is unset. Plain onClick handlers, not <form action>:
// useConfirm() inside a form action never opens its dialog.
function CollectionDetailsForm({
  looks,
  existing,
  onCreated,
  onDeleted,
}: {
  looks: LookOption[];
  existing?: CollectionDef;
  onCreated?: (key: string) => void;
  onDeleted?: () => void;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [label, setLabel] = useState(existing?.label ?? "");
  const [shortLabel, setShortLabel] = useState(existing && existing.shortLabel !== existing.label ? existing.shortLabel : "");
  const [emoji, setEmoji] = useState(existing?.emoji ?? "");
  const [look, setLook] = useState<string>(existing?.look ?? looks[0]?.key ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useBusyState(false);

  async function handleSave() {
    setError(null);
    setSaved(false);
    setPending(true);
    try {
      const input = { label, shortLabel, emoji, look };
      if (existing) {
        const result = await updateCollection(existing.key, input);
        if (!result.ok) return setError(result.error);
        setSaved(true);
      } else {
        const result = await createCollection(input);
        if (!result.ok) return setError(result.error);
        setLabel("");
        setShortLabel("");
        setEmoji("");
        if (result.key) onCreated?.(result.key);
      }
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleDelete() {
    if (!existing) return;
    if (!(await confirm(`Delete the "${existing.label}" collection? Its page, copy, images and item list are removed. The gems and jewelry themselves are not touched.`))) return;
    setError(null);
    setPending(true);
    try {
      const result = await deleteCollection(existing.key);
      if (!result.ok) return setError(result.error);
      onDeleted?.();
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <Label htmlFor={`col-label-${existing?.key ?? "new"}`}>Name</Label>
        <Input id={`col-label-${existing?.key ?? "new"}`} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Bridal Blues" maxLength={80} />
      </div>
      <div className="flex flex-wrap gap-4">
        <div>
          <Label htmlFor={`col-short-${existing?.key ?? "new"}`}>Short name (optional)</Label>
          <Input id={`col-short-${existing?.key ?? "new"}`} value={shortLabel} onChange={(e) => setShortLabel(e.target.value)} placeholder="Used on tabs and links" maxLength={40} className="w-64" />
        </div>
        <div>
          <Label htmlFor={`col-emoji-${existing?.key ?? "new"}`}>Emoji (optional)</Label>
          <Input id={`col-emoji-${existing?.key ?? "new"}`} value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={8} className="w-24" />
        </div>
      </div>
      <div>
        <Label>Look</Label>
        <p className="mb-2 text-xs text-charcoal/50">The colours, fonts and background effects the page uses — borrowed from a built-in collection.</p>
        <div className="flex flex-wrap gap-2">
          {looks.map((l) => (
            <button
              key={l.key}
              type="button"
              onClick={() => setLook(l.key)}
              className={cn(
                "rounded-full border px-4 py-2 text-sm transition-colors",
                look === l.key ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/70 hover:border-charcoal/40",
              )}
            >
              {l.emoji} {l.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="gold" size="sm" disabled={pending || !label.trim()} onClick={handleSave}>
          {pending ? "Saving..." : existing ? "Save details" : "Create collection"}
        </Button>
        {existing && (
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={handleDelete}>
            Delete collection
          </Button>
        )}
        {saved && !error && <span className="text-sm text-green-700">Saved.</span>}
      </div>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
