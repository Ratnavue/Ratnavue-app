import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasStaffArea, marketFilterFor } from "@/lib/rbac";
import { getAllCollections } from "@/lib/collections";
import { BackLink } from "@/components/admin/BackLink";
import { CollectionOrderList } from "@/components/admin/CollectionOrderList";
import { cn } from "@/lib/utils";

const firstImage = { where: { type: "IMAGE" as const }, orderBy: { sortOrder: "asc" as const }, take: 1, select: { url: true } };

/**
 * The order items appear in on each collection's page — for STAFF with the
 * catalog area as well as admins (everything else about collections is on
 * the admin-only Collections page). A STAFF member scoped to one store sees
 * and moves only that store's items.
 */
export default async function CollectionOrderPage({ searchParams }: PageProps<"/admin/collection-order">) {
  const user = (await auth())?.user;
  if (!user || !hasStaffArea(user, "catalog")) notFound();
  const scope = marketFilterFor(user);

  const [collections, { c }] = await Promise.all([getAllCollections(), searchParams]);
  if (collections.length === 0) notFound();
  const active = collections.find((d) => d.key === c) ?? collections[0];

  const [rows, counts] = await Promise.all([
    prisma.subcultureCollectionItem.findMany({
      where: { collection: active.key },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        featured: true,
        gemstone: { select: { name: true, market: true, isPublished: true, media: firstImage } },
        jewelry: { select: { name: true, market: true, isPublished: true, media: firstImage } },
      },
    }),
    prisma.subcultureCollectionItem.findMany({
      select: { collection: true, gemstone: { select: { market: true } }, jewelry: { select: { market: true } } },
    }),
  ]);
  const inScope = (market: string | undefined) => !!market && (!scope || market === scope);
  const countFor = (key: string) => counts.filter((r) => r.collection === key && inScope((r.gemstone ?? r.jewelry)?.market)).length;

  const items = rows.flatMap((r) => {
    const listing = r.gemstone ?? r.jewelry;
    if (!listing || !inScope(listing.market)) return [];
    return [{
      id: r.id,
      name: listing.name,
      kind: r.gemstone ? "Gemstone" : "Jewelry",
      market: listing.market,
      published: listing.isPublished,
      featured: r.featured,
      imageUrl: listing.media[0]?.url ?? null,
    }];
  });

  return (
    <div>
      <BackLink href={user.role === "ADMIN" ? "/admin/alt-collections" : "/admin/jewelry"} label={user.role === "ADMIN" ? "Back to Collections" : "Back to Jewelry"} />
      <h1 className="font-serif text-3xl text-charcoal">Collection order</h1>
      <p className="mt-1 max-w-2xl text-sm text-charcoal/60">
        The order items appear in on each collection&apos;s page — the first ones are seen first. Put items in a collection
        from their own edit page (the Collections section).
        {scope && <> You&apos;re seeing the {scope === "lk" ? "Sri Lanka" : "international"} store&apos;s items only.</>}
      </p>

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Collections">
        {collections.map((d) => (
          <Link
            key={d.key}
            href={`/admin/collection-order?c=${encodeURIComponent(d.key)}`}
            className={cn(
              "rounded-full border px-4 py-2 text-sm transition-colors",
              d.key === active.key ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/70 hover:border-charcoal/40",
            )}
          >
            {d.emoji && <span aria-hidden className="mr-1.5">{d.emoji}</span>}
            {d.label}
            <span className="ml-1.5 text-xs opacity-70">{countFor(d.key)}</span>
          </Link>
        ))}
      </nav>

      <div className="mt-6 max-w-3xl">
        <CollectionOrderList key={active.key} items={items} showStore={!scope} />
      </div>
    </div>
  );
}
