"use server";

import { prisma } from "@/lib/prisma";
import { hasMarketAccess, requireStaffArea } from "@/lib/rbac";
import { SPECIALTY_TAGS_INCLUDE } from "@/lib/gem-constants";
import { getListingVisitorCounts } from "@/lib/visits";
import type { CatalogKind } from "@/actions/catalog-admin";
import type { ListingStatus } from "@/lib/item-number";

/** One line of an item's details: a key under admin.peek.facts, and its value as shown. */
export interface PeekFact {
  label: string;
  value: string;
}

export interface CatalogPeek {
  kind: CatalogKind;
  id: string;
  itemNumber: string;
  name: string;
  slug: string;
  market: "intl" | "lk";
  listingStatus: ListingStatus;
  stockStatus: string;
  isFeatured: boolean;
  images: { url: string; type: "IMAGE" | "VIDEO" }[];
  /** Ready to show; words that need translating come as keys (see the drawer). */
  facts: PeekFact[];
  specialties: string[];
  variants: { label: string; quantity: number }[];
  retailPrice: number | null;
  lkrRetailPrice: number | null;
  /** Only for admins. */
  costPrice: number | null;
  certificate: { lab: string | null; number: string | null; hasFile: boolean } | null;
  description: string | null;
  visitors: number;
  createdAt: string;
  updatedAt: string;
}

/** The description as plain text, cut to a few lines: the panel only gives a taste of it. */
function excerpt(markdown: string | null): string | null {
  if (!markdown) return null;
  const text = markdown
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_~#>`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  return text.length > 320 ? `${text.slice(0, 317).trimEnd()}…` : text;
}

const MEDIA = { orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }], take: 6, select: { url: true, type: true } };

const num = (n: number | null | undefined, unit = "") => (n == null ? null : `${Number(n.toFixed(2))}${unit}`);
const facts = (rows: [string, string | null | undefined][]): PeekFact[] =>
  rows.filter((r): r is [string, string] => Boolean(r[1])).map(([label, value]) => ({ label, value }));

/**
 * One gem or piece of jewelry, for the quick-view panel on the admin lists.
 * Null when it doesn't exist or is in a store this person can't see.
 */
export async function catalogPeekAction(kind: CatalogKind, id: string): Promise<CatalogPeek | null> {
  const user = await requireStaffArea("catalog");
  const admin = user.role === "ADMIN";

  if (kind === "gemstone") {
    const g = await prisma.gemstone.findUnique({
      where: { id },
      include: {
        mineral: { select: { name: true } },
        cut: { select: { name: true } },
        clarityGrade: { select: { name: true } },
        treatment: { select: { name: true } },
        origin: { select: { name: true } },
        certLab: { select: { name: true } },
        specialtyTags: SPECIALTY_TAGS_INCLUDE,
        media: MEDIA,
      },
    });
    if (!g || !hasMarketAccess(user, g.market)) return null;
    const visitors = (await getListingVisitorCounts("gem", [g.id])).get(g.id) ?? 0;
    const dims = [g.lengthMm, g.widthMm, g.depthMm].filter((d): d is number => d != null);
    return {
      kind,
      id: g.id,
      itemNumber: g.itemNumber,
      name: g.name,
      slug: g.slug,
      market: g.market === "lk" ? "lk" : "intl",
      listingStatus: g.listingStatus,
      stockStatus: g.stockStatus,
      isFeatured: g.market === "lk" ? g.isFeaturedLk || g.isFeatured : g.isFeatured,
      images: g.media,
      facts: facts([
        ["mineral", g.mineral.name],
        ["variety", g.variety],
        ["cut", g.cut.name],
        [g.isLot ? "totalWeight" : "weight", num(g.caratWeight, " ct")],
        ["stones", g.isLot ? (g.stoneCount ? String(g.stoneCount) : "—") : null],
        ["dimensions", dims.length ? `${dims.map((d) => Number(d.toFixed(2))).join(" × ")} mm` : null],
        ["colour", g.colorLabel],
        ["clarity", g.clarityGrade.name],
        ["treatment", g.treatment.name],
        ["origin", g.origin.name],
      ]),
      specialties: g.specialtyTags.map((s) => s.name),
      variants: [],
      retailPrice: g.retailPrice,
      lkrRetailPrice: g.lkrRetailPrice,
      costPrice: admin ? g.costPrice : null,
      certificate: g.certLab || g.certReportNumber || g.certFileUrl ? { lab: g.certLab?.name ?? null, number: g.certReportNumber, hasFile: Boolean(g.certFileUrl) } : null,
      description: excerpt(g.description),
      visitors,
      createdAt: g.createdAt.toISOString(),
      updatedAt: g.updatedAt.toISOString(),
    };
  }

  const p = await prisma.jewelryPiece.findUnique({
    where: { id },
    include: { media: MEDIA, variants: { select: { label: true, quantity: true }, orderBy: { sortOrder: "asc" } } },
  });
  if (!p || !hasMarketAccess(user, p.market)) return null;
  const visitors = (await getListingVisitorCounts("jewelry", [p.id])).get(p.id) ?? 0;
  return {
    kind,
    id: p.id,
    itemNumber: p.itemNumber,
    name: p.name,
    slug: p.slug,
    market: p.market === "lk" ? "lk" : "intl",
    listingStatus: p.listingStatus,
    stockStatus: p.stockStatus,
    isFeatured: p.market === "lk" ? p.isFeaturedLk || p.isFeatured : p.isFeatured,
    images: p.media,
    // pieceType / metalType / audience / plating come as enum keys; the drawer translates them.
    facts: facts([
      ["pieceType", `piece.${p.pieceType}`],
      ["audience", `audience.${p.audience.toLowerCase()}`],
      ["metal", `metal.${p.metalType}`],
      ["purity", p.metalPurity],
      ["plating", p.plating ? `plating.${p.plating}` : null],
      ["metalWeight", num(p.metalWeightG, " g")],
      ["ringSize", p.ringSize],
      ["style", p.styleTags.length ? p.styleTags.join(", ") : null],
    ]),
    specialties: [],
    variants: p.variants,
    retailPrice: p.retailPrice,
    lkrRetailPrice: p.lkrRetailPrice,
    costPrice: admin ? p.costPrice : null,
    certificate: null,
    description: excerpt(p.description),
    visitors,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}
