import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasStaffArea, marketFilterFor } from "@/lib/rbac";
import { toggleGemstoneFeatured } from "@/actions/catalog-admin";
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
import { SpecialtyBadges } from "@/components/catalog/SpecialtyBadges";
import { SPECIALTY_TAGS_INCLUDE } from "@/lib/gem-constants";
import { getListingVisitorCounts } from "@/lib/visits";
import { CARD_TABLE, CARD_THEAD, CARD_TBODY, CARD_TR, CARD_TD, CARD_FIRST, CARD_SECOND } from "@/components/admin/responsive-table";

const PAGE_SIZE = 20;

export default async function AdminGemsPage({ searchParams }: PageProps<"/admin/gems">) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [session, t, ts, locale] = await Promise.all([auth(), getTranslations("admin.catalog"), getTranslations("admin.store"), getLocale()]);
  const user = session?.user;
  if (!user || !hasStaffArea(user, "catalog")) notFound();
  const staff = user.role === "STAFF";
  // A STAFF member scoped to one store only ever sees that store's items,
  // whatever the query string asks for.
  const scopedMarket = marketFilterFor(user);
  const store = scopedMarket ?? parseStoreFilter(sp.market);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = parseListingStatusFilter(sp.status);
  // The search box takes a name or an item number ("G-000123", "g123").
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

  const [gems, total] = await Promise.all([
    prisma.gemstone.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { mineral: true, cut: true, certLab: { select: { name: true } }, specialtyTags: SPECIALTY_TAGS_INCLUDE },
    }),
    prisma.gemstone.count({ where }),
  ]);
  const visitorCounts = await getListingVisitorCounts("gem", gems.map((g) => g.id));
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl text-charcoal">{t("gems.title")}</h1>
        <div className="flex gap-2">
          {(!scopedMarket || scopedMarket === "intl") && (
            <Link href="/admin/gems/new">
              <Button variant="gold">{t("gems.addIntl")}</Button>
            </Link>
          )}
          {(!scopedMarket || scopedMarket === "lk") && (
            <Link href="/admin/gems/new?market=lk">
              <Button variant="outline">{t("gems.addLk")}</Button>
            </Link>
          )}
        </div>
      </div>
      <p className="mt-1 text-sm text-charcoal/60">
        {t("gems.intro")}{" "}
        <Link href="/admin/content/home" className="underline decoration-charcoal/30 underline-offset-2 hover:text-gold">
          {t("list.homeContent")}
        </Link>.
      </p>

      <div className="mt-4">
        <AdminSearchBox placeholder={t("list.search")} />
      </div>

      {!scopedMarket && <StoreFilterTabs basePath="/admin/gems" current={store} q={q} status={status} />}
      <ListingStatusFilterTabs basePath="/admin/gems" current={status} q={q} market={scopedMarket ? undefined : store} />

      <CatalogBulkSelectionProvider items={gems.map((x) => ({ id: x.id, status: x.listingStatus }))}>
        <CatalogPeekDrawer kind="gemstone" ids={gems.map((x) => x.id)} />
        <CatalogBulkToolbar kind="gemstone" />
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
                <th className="px-4 py-3">{t("gems.mineral")}</th>
                <th className="px-4 py-3">{t("gems.cut")}</th>
                <th className="px-4 py-3">{t("gems.carat")}</th>
                <th className="px-4 py-3">{t("gems.certification")}</th>
                <th className="px-4 py-3">{t("list.retailPrice")}</th>
                <th className="px-4 py-3">{t("list.stock")}</th>
                <th className="px-4 py-3">{t("list.listing")}</th>
                <th className="px-4 py-3" title={t("list.visitorsHint")}>{t("list.visitors")}</th>
              </tr>
            </thead>
            <tbody className={CARD_TBODY}>
              {gems.map((gem) => (
                <tr key={gem.id} className={CARD_TR}>
                  <td data-label={t("list.select")} className={CARD_TD}>
                    <CatalogRowCheckbox id={gem.id} />
                  </td>
                  <td data-label={t("list.featured")} className={CARD_TD}>
                    {!staff && (
                      <ToggleFeaturedButton
                        featured={gem.isFeatured}
                        store={gem.market === "lk" ? "lk" : "intl"}
                        onToggle={toggleGemstoneFeatured.bind(null, gem.id)}
                      />
                    )}
                  </td>
                  <td data-label={t("list.itemNumber")} className={`${CARD_TD} whitespace-nowrap font-mono text-xs text-charcoal/70`}>{gem.itemNumber}</td>
                  <td className={CARD_FIRST}>
                    <div className="flex items-center gap-1">
                      <Link href={`/admin/gems/${gem.id}`} className="text-charcoal hover:text-gold">{gem.name}</Link>
                      <CatalogPeekButton id={gem.id} name={gem.name} />
                    </div>
                    <SpecialtyBadges specialties={gem.specialtyTags} className="mt-1" />
                  </td>
                  <td data-label={t("list.store")} className={CARD_TD}>
                    <Badge className={gem.market === "lk" ? "border-gold/40 bg-gold/15 text-charcoal" : "border-border-subtle bg-charcoal/5 text-charcoal/70"}>
                      {gem.market === "lk" ? ts("lk") : ts("intl")}
                    </Badge>
                  </td>
                  <td data-label={t("gems.mineral")} className={`${CARD_TD} text-charcoal/70`}>{gem.mineral.name}</td>
                  <td data-label={t("gems.cut")} className={`${CARD_TD} text-charcoal/70`}>{gem.cut.name}</td>
                  <td data-label={t("gems.carat")} className={`${CARD_TD} text-charcoal/70`}>{t("gems.ct", { weight: gem.caratWeight })}{gem.isLot && ` · ${gem.stoneCount ? t("gems.lotOf", { count: gem.stoneCount }) : t("gems.lot")}`}</td>
                  <td data-label={t("gems.certification")} className={CARD_TD}>
                    {/* Certified = a lab is set; the report number (if any) beneath it. */}
                    {gem.certLab ? (
                      <div className="flex flex-col items-end gap-0.5 lg:items-start">
                        <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">{t("gems.certified")}</Badge>
                        <span className="text-xs text-charcoal/75">{gem.certLab.name}</span>
                        {gem.certReportNumber && <span className="font-mono text-[11px] text-charcoal/55">{gem.certReportNumber}</span>}
                      </div>
                    ) : gem.certFileUrl || gem.certReportNumber ? (
                      // Certificate details without a lab picked — worth fixing,
                      // since the storefront's certified badge needs the lab.
                      <div className="flex flex-col items-end gap-0.5 lg:items-start">
                        <span className="text-xs text-charcoal/70">{t("gems.certOnFile")}</span>
                        {gem.certReportNumber && <span className="font-mono text-[11px] text-charcoal/55">{gem.certReportNumber}</span>}
                        <span className="text-[11px] text-amber-700">{t("gems.noLab")}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-charcoal/45">{t("gems.notCertified")}</span>
                    )}
                  </td>
                  <td data-label={t("list.retailPrice")} className={`${CARD_TD} text-charcoal/70`}>
                    {gem.market === "lk"
                      ? gem.lkrRetailPrice != null ? formatPrice(gem.lkrRetailPrice, "LKR") : "—"
                      : gem.retailPrice != null ? formatPrice(gem.retailPrice) : "—"}
                  </td>
                  <td data-label={t("list.stock")} className={CARD_SECOND}><StockBadge status={gem.stockStatus} /></td>
                  <td data-label={t("list.listing")} className={CARD_TD}><ListingStatusMenu kind="gemstone" id={gem.id} status={gem.listingStatus} /></td>
                  <td data-label={t("list.visitors")} className={`${CARD_TD} text-charcoal/70`}>{(visitorCounts.get(gem.id) ?? 0).toLocaleString(locale)}</td>
                </tr>
              ))}
              {gems.length === 0 && (
                <tr className="max-lg:block"><td colSpan={13} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">{t("gems.empty")}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </CatalogBulkSelectionProvider>

      <Pagination currentPage={page} totalPages={totalPages} searchParams={sp} />
    </div>
  );
}
