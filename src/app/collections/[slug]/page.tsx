import type { Metadata } from "next";
import { SITE_NAME, jsonLdScript, metaDescription } from "@/lib/seo";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { getMarket } from "@/lib/market";
import { priceForMarket } from "@/lib/market-pricing";
import { getPageVisibility, getPageVisibilities } from "@/lib/page-visibility";
import { resolveCollectionBySlug } from "@/lib/subculture-content";
import { getCollectionItems, getCollectionKeysWithItems, toCollectionCardData } from "@/lib/subculture-items";
import { SUBCULTURE_KEYS, collectionTheme } from "@/lib/subculture-collections";
import { AlternativeCollectionPage } from "@/components/collections/AlternativeCollectionPage";

const BASE_URL = process.env.AUTH_URL ?? "http://localhost:3000";

// Resolves the URL's slug segment to a collection — slugs are
// admin-editable (SubcultureContent.urlSlug) and collections can be
// created by admins, so this scans whatever's currently saved rather than
// assuming slug === key. See resolveCollectionBySlug.
const resolveBySlug = resolveCollectionBySlug;

export function generateStaticParams() {
  // A build-time hint only — dynamicParams stays enabled (the default),
  // so a slug renamed after this build still resolves on-demand rather
  // than 404ing until the next deploy. See resolveBySlug.
  return SUBCULTURE_KEYS.map((key) => ({ slug: key }));
}

export async function generateMetadata({ params }: PageProps<"/collections/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const resolved = await resolveBySlug(slug);
  if (!resolved) return {};
  const { def, all } = resolved;
  const key = def.key;

  const visibility = await getPageVisibility(key);
  // Deliberately not indexed while Hidden — a direct visit still 404s
  // below, but this also keeps a stale cached metadata entry from ever
  // pointing search engines at a page that isn't there.
  if (visibility === "HIDDEN") return { robots: { index: false, follow: false } };

  const content = all[key];
  const url = `${BASE_URL}/collections/${content.urlSlug}`;
  // Admin-written copy can run past what search results show; trimmed on whole words.
  const description = metaDescription(content.seoDescription);
  return {
    title: content.seoTitle,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: content.seoTitle,
      description,
      url,
      siteName: SITE_NAME,
      type: "website",
      images: content.ogImage ? [{ url: content.ogImage }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: content.seoTitle,
      description,
      images: content.ogImage ? [content.ogImage] : undefined,
    },
  };
}

export default async function SubcultureCollectionPage({ params }: PageProps<"/collections/[slug]">) {
  const { slug } = await params;
  const resolved = await resolveBySlug(slug);
  // No collection currently owns this slug — a plain 404, same as any
  // other unknown route (covers both a typo'd URL and a slug that was
  // renamed away from).
  if (!resolved) notFound();
  const { def, defs, all } = resolved;
  const key = def.key;

  const visibility = await getPageVisibility(key);
  // Hidden reads as though the route doesn't exist — same convention
  // /promotions and /auction already use (see getPageVisibility's own
  // doc comment: defaults to HIDDEN until an admin turns a page on).
  if (visibility === "HIDDEN") notFound();

  const [allRows, visibilities, session, market, designStudioVisibility] = await Promise.all([
    getCollectionItems(key),
    getPageVisibilities(defs.map((d) => d.key)),
    auth(),
    getMarket(),
    getPageVisibility("design-studio"),
  ]);
  // The international and Sri Lanka catalogs never overlap, so a collection
  // shows only the published items that belong to the visitor's own
  // storefront — with that storefront's prices (rupees on /lk).
  const rawRows = allRows.filter((row) => {
    const item = row.gemstone ?? row.jewelry;
    return item?.isPublished && item.market === market;
  });
  // A collection with nothing to show on this storefront hides itself: a
  // plain 404 rather than an empty themed page, and no links point to it.
  if (rawRows.length === 0) notFound();
  const withItems = await getCollectionKeysWithItems(market);
  const rows = rawRows.map((row) => ({
    ...row,
    gemstone: row.gemstone && priceForMarket(row.gemstone, market),
    jewelry: row.jewelry && priceForMarket(row.jewelry, market),
  }));

  const content = all[key];
  const items = rows.map(toCollectionCardData).filter((item) => item !== null);
  const liveCollections = defs
    .filter((d) => d.key !== key && visibilities[d.key] === "LIVE" && withItems.has(d.key))
    .map((d) => ({ key: d.key, emoji: d.emoji, shortLabel: d.shortLabel, urlSlug: all[d.key].urlSlug }));
  const theme = collectionTheme(def);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: content.seoTitle,
    description: content.seoDescription,
    url: `${BASE_URL}/collections/${content.urlSlug}`,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: items.slice(0, 24).map((item, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${BASE_URL}${item.href}`,
        name: item.name,
      })),
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />
      <AlternativeCollectionPage
        theme={theme}
        content={content}
        items={items}
        otherCollections={liveCollections}
        isSignedIn={!!session?.user}
        designStudioEnabled={designStudioVisibility === "LIVE"}
      />
    </>
  );
}
