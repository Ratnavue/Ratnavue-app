import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasStaffArea, marketFilterFor } from "@/lib/rbac";
import { toggleJewelryFeatured } from "@/actions/catalog-admin";
import { StockBadge, Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { ToggleFeaturedButton } from "@/components/admin/ToggleFeaturedButton";
import { StoreFilterTabs, ListingStatusFilterTabs, parseStoreFilter, parseListingStatusFilter } from "@/components/admin/StoreFilterTabs";
import { ListingStatusMenu } from "@/components/admin/ListingStatusMenu";
import { CatalogPeekButton, CatalogPeekDrawer } from "@/components/admin/CatalogPeek";
import { parseItemNumber } from "@/lib/item-number";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { CatalogBulkSelectionProvider, CatalogRowCheckbox, CatalogBulkToolbar, CatalogSelectAll } from "@/components/admin/CatalogBulkSelection";
import { formatPrice } from "@/lib/utils";
import { getListingVisitorCounts } from "@/lib/visits";
import { CARD_TABLE, CARD_THEAD, CARD_TBODY, CARD_TR, CARD_TD, CARD_FIRST, CARD_SECOND } from "@/components/admin/responsive-table";

const PAGE_SIZE = 20;

export default async function AdminJewelryPage({ searchParams }: PageProps<"/admin/jewelry">) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [session, t, ts, locale] = await Promise.all([auth(), getTranslations("admin.catalog"), getTranslations("admin.store"), getLocale()]);
  const user = session?.user;
  if (!user || !hasStaffArea(user, "catalog")) notFound();
  const scopedMarket = marketFilterFor(user);
  const store = scopedMarket ?? parseStoreFilter(sp.market);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = parseListingStatusFilter(sp.status);
  // The search box takes a name or an item number ("J-000123", "j123").
  const searchedNumber = q ? parseItemNumber(q)?.itemNumber : undefined;
  const where = {
    ...(store === "all" ? {} : { market: store }),
    ...(status === "all" ? {} : { listingStatus: status }),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" as const } },
            { itemNumber: { contains: searchedNumber ?? q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [pieces, total] = await Promise.all([
    prisma.jewelryPiece.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      // Units on sale per variant, for the Stock column.
      include: { variants: { select: { id: true, label: true, quantity: true }, orderBy: { sortOrder: "asc" } } },
    }),
    prisma.jewelryPiece.count({ where }),
  ]);
  const visitorCounts = await getListingVisitorCounts("jewelry", pieces.map((p) => p.id));
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl text-charcoal">{t("jewelry.title")}</h1>
        <div className="flex gap-2">
          {(!scopedMarket || scopedMarket === "intl") && (
            <Link href="/admin/jewelry/new">
              <Button variant="gold">{t("jewelry.addIntl")}</Button>
            </Link>
          )}
          {(!scopedMarket || scopedMarket === "lk") && (
            <Link href="/admin/jewelry/new?market=lk">
              <Button variant="outline">{t("jewelry.addLk")}</Button>
            </Link>
          )}
        </div>
      </div>
      <p className="mt-1 text-sm text-charcoal/60">
        {t("jewelry.intro")}{" "}
        <Link href="/admin/content/home" className="underline decoration-charcoal/30 underline-offset-2 hover:text-gold">
          {t("list.homeContent")}
        </Link>.
      </p>

      <div className="mt-4">
        <AdminSearchBox placeholder={t("list.search")} />
      </div>

      <StoreFilterTabs basePath="/admin/jewelry" current={store} q={q} status={status} />
      <ListingStatusFilterTabs basePath="/admin/jewelry" current={status} q={q} market={scopedMarket ? undefined : store} />

      <CatalogBulkSelectionProvider items={pieces.map((x) => ({ id: x.id, status: x.listingStatus }))}>
        <CatalogPeekDrawer kind="jewelry" ids={pieces.map((x) => x.id)} />
        <CatalogBulkToolbar kind="jewelry" />
        <div className="mt-4 relative overflow-x-auto rounded-xl border border-border-subtle bg-surface">
          <table className={CARD_TABLE}>
            <thead className={CARD_THEAD}>
              <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
                <th className="w-10 px-4 py-3">
                  <CatalogSelectAll />
                </th>
                <th className="w-10 px-4 py-3">
                  <span className="sr-only">{t("list.featured")}</span>
                </th>
                <th className="px-4 py-3">{t("list.itemNumber")}</th>
                <th className="px-4 py-3">{t("list.name")}</th>
                <th className="px-4 py-3">{t("list.store")}</th>
                <th className="px-4 py-3">{t("jewelry.type")}</th>
                <th className="px-4 py-3">{t("jewelry.metal")}</th>
                <th className="px-4 py-3">{t("list.retailPrice")}</th>
                <th className="px-4 py-3">{t("list.stock")}</th>
                <th className="px-4 py-3">{t("list.listing")}</th>
                <th className="px-4 py-3" title={t("list.visitorsHint")}>{t("list.visitors")}</th>
              </tr>
            </thead>
            <tbody className={CARD_TBODY}>
              {pieces.map((piece) => (
                <tr key={piece.id} className={CARD_TR}>
                  <td data-label={t("list.select")} className={CARD_TD}>
                    <CatalogRowCheckbox id={piece.id} />
                  </td>
                  <td data-label={t("list.featured")} className={CARD_TD}>
                    <ToggleFeaturedButton
                      featured={piece.isFeatured}
                      store={piece.market === "lk" ? "lk" : "intl"}
                      onToggle={toggleJewelryFeatured.bind(null, piece.id)}
                    />
                  </td>
                  <td data-label={t("list.itemNumber")} className={`${CARD_TD} whitespace-nowrap font-mono text-xs text-charcoal/70`}>{piece.itemNumber}</td>
                  <td className={CARD_FIRST}>
                    <div className="flex items-center gap-1">
                      <Link href={`/admin/jewelry/${piece.id}`} className="text-charcoal hover:text-gold">{piece.name}</Link>
                      <CatalogPeekButton id={piece.id} name={piece.name} />
                    </div>
                  </td>
                  <td data-label={t("list.store")} className={CARD_TD}>
                    <Badge className={piece.market === "lk" ? "border-gold/40 bg-gold/15 text-charcoal" : "border-border-subtle bg-charcoal/5 text-charcoal/70"}>
                      {piece.market === "lk" ? ts("lk") : ts("intl")}
                    </Badge>
                  </td>
                  <td data-label={t("jewelry.type")} className={`${CARD_TD} text-charcoal/70`}>{t.has(`piece.${piece.pieceType}`) ? t(`piece.${piece.pieceType}` as "piece.RING") : piece.pieceType}</td>
                  <td data-label={t("jewelry.metal")} className={`${CARD_TD} text-charcoal/70`}>{t.has(`metal.${piece.metalType}`) ? t(`metal.${piece.metalType}` as "metal.GOLD") : piece.metalType}</td>
                  <td data-label={t("list.retailPrice")} className={`${CARD_TD} text-charcoal/70`}>
                    {piece.market === "lk"
                      ? piece.lkrRetailPrice != null ? formatPrice(piece.lkrRetailPrice, "LKR") : "—"
                      : piece.retailPrice != null ? formatPrice(piece.retailPrice) : "—"}
                  </td>
                  <td data-label={t("list.stock")} className={CARD_SECOND}>
                    <StockBadge status={piece.stockStatus} />
                    {piece.variants.length > 0 && (
                      <div className="mt-1 text-xs text-charcoal/65">
                        <p className="font-medium text-charcoal/80">{t("jewelry.left", { count: piece.variants.reduce((n, v) => n + v.quantity, 0) })}</p>
                        <p>{piece.variants.map((v) => `${v.label}: ${v.quantity}`).join(" · ")}</p>
                      </div>
                    )}
                  </td>
                  <td data-label={t("list.listing")} className={CARD_TD}><ListingStatusMenu kind="jewelry" id={piece.id} status={piece.listingStatus} /></td>
                  <td data-label={t("list.visitors")} className={`${CARD_TD} text-charcoal/70`}>{(visitorCounts.get(piece.id) ?? 0).toLocaleString(locale)}</td>
                </tr>
              ))}
              {pieces.length === 0 && (
                <tr className="max-lg:block"><td colSpan={11} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">{t("jewelry.empty")}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </CatalogBulkSelectionProvider>

      <Pagination currentPage={page} totalPages={totalPages} searchParams={sp} />
    </div>
  );
}
