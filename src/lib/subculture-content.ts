import { prisma } from "@/lib/prisma";
import { getPageContent, savePageContent } from "@/lib/page-content";
import { isSubcultureKey, type CollectionDef, type SubcultureKey } from "@/lib/subculture-collections";
import { getAllCollections, getCollectionDef } from "@/lib/collections";

// Admin-editable copy/images for each hidden subculture landing page
// (/admin/alt-collections, public route /collections/[slug]). Split out
// from page-content.ts the same way about-blocks.ts is, and re-exported
// there — art direction (colors/fonts/decor) stays in
// subculture-collections.ts, product membership in
// SubcultureCollectionItem; this is only "what to say and which photos to
// show." One PageContent row per collection, keyed `collection:<slug>`,
// so (unlike SeasonalContent's single shared row) each collection's saved
// content can never bleed into another's.

export interface SubcultureImage {
  src: string;
  alt: string;
}

export interface SubcultureContent {
  /** The public /collections/<urlSlug> path segment — admin-editable
   * (src/actions/subculture-content.ts's updateSubcultureSlug), decoupled
   * from this collection's internal SubcultureKey so renaming the URL
   * never touches PageVisibility, SubcultureCollectionItem, or this row's
   * own storage key, all of which stay keyed by the stable internal id.
   * Defaults to that internal id. Takes effect immediately — the route
   * resolves whatever's currently saved here on every request, not a
   * build-time list — but the old URL simply 404s once changed; nothing
   * redirects it forward. */
  urlSlug: string;
  heroKicker: string;
  heroHeading: string;
  heroSubtext: string;
  heroCtaLabel: string;
  /** Empty string = no image yet — the page falls back to its themed
   * gradient + decor (see AlternativeCollectionPage), same "graceful
   * empty state" convention GemCard's GemVisualizer fallback uses. */
  heroImage: string;
  heroImageAlt: string;
  /** Optional tighter crop for narrow viewports — falls back to
   * heroImage when unset, same idea as HomeContent's HeroSlide.focusX
   * but as a distinct asset rather than a focal point, since these hero
   * images are meant to be full-bleed portrait-friendly crops. */
  heroImageMobile: string;

  introKicker: string;
  introHeading: string;
  introBody: string;

  backgroundImage: string;
  backgroundImageAlt: string;

  bannerImages: SubcultureImage[];
  lifestyleImages: SubcultureImage[];

  crossLinkBlurb: string;

  seoTitle: string;
  seoDescription: string;
  ogImage: string;

  /** Listed in the home page's Collections row (when it's live and has items). */
  showOnHome: boolean;
}

const BASE_DEFAULTS: Omit<SubcultureContent, "urlSlug" | "heroKicker" | "heroHeading" | "heroSubtext" | "heroCtaLabel" | "introKicker" | "introHeading" | "introBody" | "seoTitle" | "seoDescription" | "crossLinkBlurb"> = {
  heroImage: "",
  heroImageAlt: "",
  heroImageMobile: "",
  backgroundImage: "",
  backgroundImageAlt: "",
  bannerImages: [],
  lifestyleImages: [],
  ogImage: "",
  showOnHome: true,
};

export const DEFAULT_SUBCULTURE_CONTENT: Record<SubcultureKey, SubcultureContent> = {
  "goth-dark-romantic": {
    ...BASE_DEFAULTS,
    urlSlug: "goth-dark-romantic",
    heroKicker: "Goth / Dark Romantic",
    heroHeading: "Beauty in the Dark.",
    heroSubtext: "Natural gemstones crafted for those who find elegance beyond the ordinary.",
    heroCtaLabel: "Explore the Collection",
    introKicker: "Dark Romantic",
    introHeading: "Elegance, after the sun goes down.",
    introBody:
      "Black spinel, dark garnet, and deep sapphire, set in antique silver — drawn from Victorian ironwork, cathedral windows, and candlelight rather than costume. Every piece here is built the same way as the rest of the house: natural stones, honestly graded, quietly worn.",
    crossLinkBlurb: "Explore Another Side of the Dark",
    seoTitle: "Gothic & Dark Romantic Gemstone Jewelry",
    seoDescription:
      "Elegant gothic and dark romantic fine jewelry in black spinel, garnet, amethyst and onyx — natural gemstones and sterling silver, for those who find beauty after dark.",
  },
  "vampire-gothic-fantasy": {
    ...BASE_DEFAULTS,
    urlSlug: "vampire-gothic-fantasy",
    heroKicker: "Vampire / Gothic Fantasy",
    heroHeading: "Born After Dark.",
    heroSubtext: "Deep color. Ancient beauty. Jewelry for the night.",
    heroCtaLabel: "Enter the Collection",
    introKicker: "Gothic Fantasy",
    introHeading: "Colour with a pulse.",
    introBody:
      "Garnet and ruby red, midnight black spinel, and twilight amethyst — a darker, more cinematic edit than Goth's quiet elegance. Moonlit towers and crimson velvet inform the mood; the stones themselves are the same honestly-graded natural gems as everywhere else in the house.",
    crossLinkBlurb: "Explore Another Side of the Dark",
    seoTitle: "Vampire & Gothic Fantasy Gemstone Jewelry",
    seoDescription:
      "Dramatic vampire and gothic fantasy fine jewelry — deep garnet, ruby, black spinel and amethyst in sterling silver, for jewelry made for the night.",
  },
  "dark-academia": {
    ...BASE_DEFAULTS,
    urlSlug: "dark-academia",
    heroKicker: "Dark Academia",
    heroHeading: "For Those Who Appreciate the Uncommon.",
    heroSubtext: "Natural gemstones, quiet luxury and timeless craftsmanship.",
    heroCtaLabel: "Browse the Collection",
    introKicker: "Quiet Luxury",
    introHeading: "A private study, not a spectacle.",
    introBody:
      "Smoky quartz, deep sapphire, and warm garnet in oval, cushion, and signet-inspired settings — understated pieces that would sit as comfortably beside a fountain pen and a leather-bound book as anywhere else. Minimal silver settings, vintage-inspired lines, nothing ornamental for its own sake.",
    crossLinkBlurb: "Explore Another Side of the Dark",
    seoTitle: "Dark Academia Gemstone Jewelry",
    seoDescription:
      "Understated dark academia fine jewelry — smoky quartz, sapphire, garnet and amethyst in signet-inspired sterling silver settings, quiet luxury and timeless craftsmanship.",
  },
  "metal-rock": {
    ...BASE_DEFAULTS,
    urlSlug: "metal-rock",
    heroKicker: "Metal / Rock",
    heroHeading: "Wear It Loud.",
    heroSubtext: "Raw materials. Dark stones. Uncompromising character.",
    heroCtaLabel: "Shop the Arsenal",
    introKicker: "Uncompromising",
    introHeading: "Built heavier, worn harder.",
    introBody:
      "Black spinel, onyx, and hematite set in heavy silver — chunkier rings, signet shapes, and bold pendants with industrial, geometric lines. Unisex by design, powerful without tipping into costume — the same natural stones and sterling craftsmanship as the rest of the house, just built for a bigger stage.",
    crossLinkBlurb: "Explore Another Side of the Dark",
    seoTitle: "Metal & Rock Gemstone Jewelry",
    seoDescription:
      "Bold metal and rock fine jewelry — black spinel, onyx, hematite and labradorite in heavy sterling silver, chunky rings and statement pendants for men and women.",
  },
  "witchy-occult": {
    ...BASE_DEFAULTS,
    urlSlug: "witchy-occult",
    heroKicker: "Witchy / Occult",
    heroHeading: "Wear What Calls to You.",
    heroSubtext: "Natural gemstones chosen for their color, character and mystery.",
    heroCtaLabel: "Open the Grimoire",
    introKicker: "Mystic",
    introHeading: "Moon phases, quietly worn.",
    introBody:
      "Labradorite's shifting sheen, deep amethyst, grounding black spinel and warm garnet — organised by mood rather than category: Moon, Shadow, Mystic, Ember. Botanical and celestial in spirit, gemstone-first in practice — never a costume-shop occult store.",
    crossLinkBlurb: "Explore Another Side of the Dark",
    seoTitle: "Witchy & Occult Gemstone Jewelry",
    seoDescription:
      "Mystical witchy and occult fine jewelry — labradorite, amethyst, black tourmaline and garnet in sterling silver, natural gemstones chosen for color, character and mystery.",
  },
};

function contentKey(key: string): string {
  return `collection:${key}`;
}

/** Starting copy for an admin-created collection, written around its name
 * — every field is editable afterwards like any built-in's. */
export function defaultContentFor(def: CollectionDef, urlSlug?: string): SubcultureContent {
  if (!def.custom && isSubcultureKey(def.key)) return DEFAULT_SUBCULTURE_CONTENT[def.key];
  return {
    ...BASE_DEFAULTS,
    urlSlug: urlSlug ?? def.key,
    heroKicker: def.label,
    heroHeading: def.label,
    heroSubtext: "Natural gemstones and fine jewelry, chosen for this collection.",
    heroCtaLabel: "Explore the Collection",
    introKicker: def.shortLabel,
    introHeading: def.label,
    introBody: "",
    crossLinkBlurb: "Explore Another Collection",
    seoTitle: `${def.label} Gemstone Jewelry`,
    seoDescription: `${def.label} — natural gemstones and fine jewelry.`,
  };
}

export async function getSubcultureContent(key: string): Promise<SubcultureContent> {
  const def = await getCollectionDef(key);
  if (!def) throw new Error(`Unknown collection: ${key}`);
  return getPageContent<SubcultureContent>(contentKey(key), defaultContentFor(def));
}

// One batched query instead of one getPageContent call per collection —
// this runs on every /collections/[slug] view (via resolveCollectionBySlug
// below), so collapsing it to a single findMany matters.
export async function getAllSubcultureContent(defs?: CollectionDef[]): Promise<Record<string, SubcultureContent>> {
  const collections = defs ?? (await getAllCollections());
  const rows = await prisma.pageContent.findMany({ where: { page: { in: collections.map((c) => contentKey(c.key)) } } });
  const byKey = new Map(rows.map((row) => [row.page, row.data]));
  const entries = collections.map((def) => {
    const data = byKey.get(contentKey(def.key));
    const defaults = defaultContentFor(def);
    const content = data && typeof data === "object" ? { ...defaults, ...(data as Partial<SubcultureContent>) } : defaults;
    return [def.key, content] as const;
  });
  return Object.fromEntries(entries);
}

export async function saveSubcultureContent(key: string, data: Partial<SubcultureContent>): Promise<void> {
  const current = await getSubcultureContent(key);
  await savePageContent(contentKey(key), { ...current, ...data });
}

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Turns a collection name into a URL slug ("Bridal & Gold" → "bridal-gold"). */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

/** Finds which collection currently owns a given public URL slug — the
 * route's one lookup step (src/app/collections/[slug]/page.tsx), so a
 * renamed slug resolves correctly on the very next request with no
 * rebuild. The list is short, so fetching everything and scanning is
 * simpler than a separate slug index. */
export async function resolveCollectionBySlug(urlSlug: string): Promise<{
  def: CollectionDef;
  defs: CollectionDef[];
  all: Record<string, SubcultureContent>;
} | null> {
  const defs = await getAllCollections();
  const all = await getAllSubcultureContent(defs);
  const def = defs.find((c) => all[c.key]?.urlSlug === urlSlug);
  return def ? { def, defs, all } : null;
}
