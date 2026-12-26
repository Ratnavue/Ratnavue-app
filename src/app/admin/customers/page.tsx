import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { Pagination } from "@/components/ui/Pagination";
import { Badge } from "@/components/ui/Badge";
import { BackLink } from "@/components/admin/BackLink";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { cn } from "@/lib/utils";
import { CARD_TABLE, CARD_THEAD, CARD_TBODY, CARD_TR, CARD_TD, CARD_FIRST, CARD_SECOND } from "@/components/admin/responsive-table";

const PAGE_SIZE = 20;

export default async function AdminCustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const type = sp.type === "WHOLESALE" ? ("WHOLESALE" as const) : sp.type === "RETAIL" ? ("RETAIL" as const) : undefined;

  const where = {
    role: "CUSTOMER" as const,
    ...(type ? { customerType: type } : {}),
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { email: { contains: q, mode: "insensitive" as const } }] } : {}),
  };
  const [customers, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { _count: { select: { quoteRequests: true, sourcingRequest: true } } },
    }),
    prisma.user.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const [t, tType, tCommon, locale] = await Promise.all([getTranslations("admin.people.customers"), getTranslations("admin.people.customerType"), getTranslations("admin.common"), getLocale()]);

  return (
    <div>
      <BackLink href="/admin" label={tCommon("backToDashboard")} />
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>

      <div className="mt-4">
        <AdminSearchBox placeholder={t("search")} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {([[t("all"), undefined], [tType("RETAIL"), "RETAIL"], [tType("WHOLESALE"), "WHOLESALE"]] as const).map(([label, value]) => (
          <Link
            key={label}
            href={`/admin/customers?${new URLSearchParams({ ...(value ? { type: value } : {}), ...(q ? { q } : {}) }).toString()}`}
            className={cn("rounded-full border px-3 py-1 text-xs", type === value ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/70")}
          >
            {label}
          </Link>
        ))}
        <Link href="/admin/customers/manual" className="rounded-full border border-border-subtle px-3 py-1 text-xs text-charcoal/70">{tType("MANUAL")}</Link>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">{t("name")}</th>
              <th className="px-4 py-3">{t("email")}</th>
              <th className="px-4 py-3">{t("type")}</th>
              <th className="px-4 py-3">{t("joined")}</th>
              <th className="px-4 py-3">{t("quotes")}</th>
              <th className="px-4 py-3">{t("sourcing")}</th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {customers.map((c) => (
              <tr key={c.id} className={CARD_TR}>
                <td className={CARD_FIRST}>
                  <Link href={`/admin/customers/${c.id}`} className="text-charcoal hover:text-gold">{c.name ?? "—"}</Link>
                </td>
                <td data-label={t("email")} className={`${CARD_TD} text-charcoal/70 max-lg:flex-col max-lg:items-start max-lg:gap-0 max-lg:text-left max-lg:[overflow-wrap:anywhere]`}>{c.email}</td>
                <td data-label={t("type")} className={CARD_SECOND}>
                  <Badge className={c.customerType === "WHOLESALE" ? "border-gold/40 bg-gold/15 text-charcoal" : "border-border-subtle bg-charcoal/5 text-charcoal/70"}>
                    {tType(c.customerType === "WHOLESALE" ? "WHOLESALE" : "RETAIL")}
                  </Badge>
                </td>
                <td data-label={t("joined")} className={`${CARD_TD} text-charcoal/70`}>{c.createdAt.toLocaleDateString(locale)}</td>
                <td data-label={t("quotes")} className={`${CARD_TD} text-charcoal/70`}>{c._count.quoteRequests}</td>
                <td data-label={t("sourcing")} className={`${CARD_TD} text-charcoal/70`}>{c._count.sourcingRequest}</td>
              </tr>
            ))}
            {customers.length === 0 && (
              <tr className="max-lg:block"><td colSpan={6} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">{t("empty")}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination currentPage={page} totalPages={totalPages} searchParams={sp} />
    </div>
  );
}
