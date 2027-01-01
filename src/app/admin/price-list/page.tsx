import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasStaffArea, marketFilterFor } from "@/lib/rbac";
import { StockBadge } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { parseItemNumber } from "@/lib/item-number";
import { formatPrice, cn } from "@/lib/utils";
import { CARD_TABLE, CARD_THEAD, CARD_TBODY, CARD_TR, CARD_TD, CARD_FIRST, CARD_SECOND } from "@/components/admin/responsive-table";

const PAGE_SIZE = 40;

// The listing fields this page may read, and no others: cost prices never
// leave the database here, whoever is looking (the "priceList" staff area
// is view-only and cost-free by design).
const PRICE_FIELDS = { id: true, itemNumber: true, name: true, market: true, stockStatus: true, retailPrice: true, lkrRetailPrice: true, price: true, lkrPrice: true } as const;

/** What's on sale now and at what price — read-only (lib/staff-permissions.ts "priceList"). */
export default async function AdminPriceListPage({ searchParams }: PageProps<"/admin/price-list">) {
  const sp = await searchParams;
  const [session, t] = await Promise.all([auth(), getTranslations("admin.priceList")]);
  const user = session?.user;
  if (!user || !(hasStaffArea(user, "priceList") || hasStaffArea(user, "catalog"))) notFound();

  const kind = sp.kind === "jewelry" ? "jewelry" : "gems";
  const page = Math.max(1, Number(sp.page) || 1);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const market = marketFilterFor(user);
  const searchedNumber = q ? parseItemNumber(q)?.itemNumber : undefined;
  const where = {
    listingStatus: "LIVE" as const,
    ...(market ? { market } : {}),
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { itemNumber: { contains: searchedNumber ?? q, mode: "insensitive" as const } }] } : {}),
  };

  type Row = { id: string; itemNumber: string; name: string; market: string; stockStatus: string; retail: number | null; reference: number | null; options: { id: string; label: string; retail: number | null; stockStatus: string }[] };
  const money = (m: string, usd: number | null, lkr: number | null) => (m === "lk" ? lkr : usd);
  let rows: Row[];
  let total: number;
  if (kind === "gems") {
    const [gems, count] = await Promise.all([
      prisma.gemstone.findMany({ where, select: PRICE_FIELDS, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      prisma.gemstone.count({ where }),
    ]);
    rows = gems.map((g) => ({ ...g, retail: money(g.market, g.retailPrice, g.lkrRetailPrice), reference: money(g.market, g.price, g.lkrPrice), options: [] }));
    total = count;
  } else {
    const [pieces, count] = await Promise.all([
      prisma.jewelryPiece.findMany({
        where,
        select: { ...PRICE_FIELDS, variants: { select: { id: true, label: true, retailPrice: true, lkrRetailPrice: true, stockStatus: true }, orderBy: { sortOrder: "asc" } } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.jewelryPiece.count({ where }),
    ]);
    rows = pieces.map((p) => {
      const retail = money(p.market, p.retailPrice, p.lkrRetailPrice);
      return {
        ...p,
        retail,
        reference: money(p.market, p.price, p.lkrPrice),
        // An option with no price of its own sells at the piece's.
        options: p.variants.map((v) => ({ id: v.id, label: v.label, retail: money(p.market, v.retailPrice, v.lkrRetailPrice) ?? retail, stockStatus: v.stockStatus })),
      };
    });
    total = count;
  }
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currency = (m: string) => (m === "lk" ? "LKR" : "USD");
  const price = (value: number | null, m: string) => (value != null ? formatPrice(value, currency(m)) : "—");

  return (
    <div>
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-1 text-sm text-charcoal/60">{t("intro")}</p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="flex gap-2">
          {(["gems", "jewelry"] as const).map((k) => (
            <Link
              key={k}
              href={`/admin/price-list?kind=${k}`}
              className={cn("rounded-full border px-3 py-1 text-sm", kind === k ? "border-charcoal bg-charcoal text-ivory" : "border-border-subtle text-charcoal/70 hover:border-gold")}
            >
              {t(`kind.${k}`)}
            </Link>
          ))}
        </div>
        <div className="min-w-0 flex-1 sm:max-w-sm">
          <AdminSearchBox placeholder={t("search")} />
        </div>
      </div>

      <table className={cn(CARD_TABLE, "mt-5")}>
        <thead className={CARD_THEAD}>
          <tr>
            <th className="px-4 py-3">{t("col.item")}</th>
            <th className="px-4 py-3">{t("col.retail")}</th>
            <th className="px-4 py-3">{t("col.reference")}</th>
            <th className="px-4 py-3">{t("col.stock")}</th>
          </tr>
        </thead>
        <tbody className={CARD_TBODY}>
          {rows.length === 0 && (
            <tr>
              <td colSpan={4} className="px-4 py-8 text-center text-charcoal/60">{t("empty")}</td>
            </tr>
          )}
          {rows.map((r) => (
            <tr key={r.id} className={CARD_TR}>
              <td className={cn(CARD_TD, CARD_FIRST)}>
                <a href={`/i/${r.itemNumber}`} target="_blank" rel="noreferrer" className="font-medium text-charcoal underline hover:text-gold-deep">
                  {r.name}
                </a>
                <span className="block font-mono text-xs text-charcoal/55">{r.itemNumber}</span>
                {r.options.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-charcoal/70">
                    {r.options.map((o) => (
                      <li key={o.id}>
                        {o.label}: {price(o.retail, r.market)}
                        {o.stockStatus !== "AVAILABLE" && <span className="text-charcoal/50"> · {t("optionSoldOut")}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </td>
              <td data-label={t("col.retail")} className={cn(CARD_TD, CARD_SECOND, "font-medium text-charcoal")}>{price(r.retail, r.market)}</td>
              <td data-label={t("col.reference")} className={cn(CARD_TD, "text-charcoal/70")}>{price(r.reference, r.market)}</td>
              <td data-label={t("col.stock")} className={CARD_TD}><StockBadge status={r.stockStatus} /></td>
            </tr>
          ))}
        </tbody>
      </table>

      <Pagination currentPage={page} totalPages={totalPages} searchParams={sp} />
    </div>
  );
}
