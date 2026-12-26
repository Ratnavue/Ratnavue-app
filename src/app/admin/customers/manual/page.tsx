import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { ManualCustomerDialog } from "@/components/admin/ledger/ManualCustomerForms";
import { CARD_FIRST, CARD_SECOND, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { Badge } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";
import { ContactLinks } from "@/components/admin/ContactLinks";

const PAGE_SIZE = 20;

export default async function ManualCustomersPage({ searchParams }: PageProps<"/admin/customers/manual">) {
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const contains = { contains: q, mode: "insensitive" as const };
  const where = q ? { OR: [{ name: contains }, { email: contains }, { phone: contains }] } : {};
  const [customers, total] = await Promise.all([
    prisma.manualCustomer.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { user: { select: { email: true } }, _count: { select: { sales: true } } },
    }),
    prisma.manualCustomer.count({ where }),
  ]);
  const [t, tType, tc] = await Promise.all([getTranslations("admin.people.manual"), getTranslations("admin.people.customerType"), getTranslations("admin.people.customers")]);

  return (
    <div>
      <BackLink href="/admin/customers" label={tc("back")} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
          <p className="mt-1 max-w-prose text-sm text-charcoal/65">{t("intro")}</p>
        </div>
        <ManualCustomerDialog />
      </div>
      <div className="mt-4"><AdminSearchBox placeholder={t("search")} /></div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">{tc("name")}</th>
              <th className="px-4 py-3">{tc("type")}</th>
              <th className="px-4 py-3">{t("contact")}</th>
              <th className="px-4 py-3">{t("account")}</th>
              <th className="px-4 py-3">{t("sales")}</th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {customers.map((c) => (
              <tr key={c.id} className={CARD_TR}>
                <td className={CARD_FIRST}><Link href={`/admin/customers/manual/${c.id}`} className="text-charcoal hover:text-gold-deep">{c.name}</Link></td>
                <td data-label={tc("type")} className={CARD_SECOND}><Badge className="border-border-subtle bg-charcoal/5 text-charcoal/75">{tType("MANUAL")}</Badge></td>
                <td data-label={t("contact")} className={`${CARD_TD} text-charcoal/75 [overflow-wrap:anywhere]`}>{c.phone || c.whatsapp || c.email ? <ContactLinks phone={c.phone} whatsapp={c.whatsapp} email={c.email} /> : t("none")}</td>
                <td data-label={t("account")} className={`${CARD_TD} text-charcoal/75 [overflow-wrap:anywhere]`}>{c.user ? t("merged", { email: c.user.email }) : t("notRegistered")}</td>
                <td data-label={t("sales")} className={`${CARD_TD} text-charcoal/75`}>{c._count.sales}</td>
              </tr>
            ))}
            {customers.length === 0 && (
              <tr className="max-lg:block"><td colSpan={5} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">{q ? t("noMatch") : t("empty")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination currentPage={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} searchParams={sp} />
    </div>
  );
}
