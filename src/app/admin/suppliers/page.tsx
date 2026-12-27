import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { SpecialtyChips } from "@/components/admin/SpecialtyChips";
import { specialtiesMatch } from "@/lib/supplier-specialties";
import { getKnownSpecialties } from "@/lib/suppliers";
import { cn } from "@/lib/utils";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { SupplierDialog } from "@/components/admin/ledger/SupplierForms";
import { CARD_FIRST, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { dealBalance, moneyByCurrency } from "@/lib/payments-shared";
import { ContactLinks } from "@/components/admin/ContactLinks";
import { SupplierFinder } from "@/components/admin/SupplierFinder";
import { loadSupplierMatchData } from "@/lib/supplier-match-data";

export default async function SuppliersPage({ searchParams }: PageProps<"/admin/suppliers">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const tag = typeof sp.tag === "string" ? sp.tag.trim() : "";
  const [all, known, tTags, match] = await Promise.all([
    prisma.supplier.findMany({
      where: tag ? { specialties: { has: tag } } : {},
      orderBy: { name: "asc" },
      include: { lots: { include: { payments: { select: { amount: true } } } } },
    }),
    getKnownSpecialties(),
    getTranslations("admin.supplierTags"),
    loadSupplierMatchData(true),
  ]);
  const t = await getTranslations("admin.ledger.suppliers");
  // Searched here rather than in the query: part of a speciality tag matches too.
  const needle = q.toLowerCase();
  const suppliers = q ? all.filter((s) => [s.name, s.role, s.phone, s.whatsapp, s.email].some((v) => v?.toLowerCase().includes(needle)) || samePhone(q, s.phone, s.whatsapp) || specialtiesMatch(s.specialties, q)) : all;
  const filterHref = (value: string | null) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (value) params.set("tag", value);
    const s = params.toString();
    return s ? `/admin/suppliers?${s}` : "/admin/suppliers";
  };

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
          <p className="mt-1 text-sm text-charcoal/65">{t("intro")}</p>
        </div>
        <SupplierDialog knownSpecialties={known.map((k) => k.tag)} />
      </div>
      <SupplierFinder suppliers={match.suppliers} contacts={match.contacts} known={known.map((k) => k.tag)} />
      <div className="mt-6"><AdminSearchBox placeholder={t("search")} /></div>
      {known.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="mr-1 text-charcoal/60">{tTags("filter")}</span>
          <Link href={filterHref(null)} className={cn("rounded-full border px-2.5 py-0.5", !tag ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/75 hover:border-gold")}>{tTags("all")}</Link>
          {known.slice(0, 24).map((k) => (
            <Link key={k.tag} href={filterHref(k.tag)} className={cn("rounded-full border px-2.5 py-0.5", tag === k.tag ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/75 hover:border-gold")}>
              {k.tag} <span className="opacity-60">{k.count}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">{t("supplier")}</th>
              <th className="px-4 py-3">{t("contact")}</th>
              <th className="px-4 py-3">{t("lots")}</th>
              <th className="px-4 py-3 text-right">{t("bought")}</th>
              <th className="px-4 py-3 text-right">{t("youOwe")}</th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {suppliers.map((s) => {
              const balances = s.lots.map(dealBalance);
              const owed = balances.filter((b) => b.owed > 0);
              return (
                <tr key={s.id} className={CARD_TR}>
                  <td className={CARD_FIRST}>
                    <Link href={`/admin/suppliers/${s.id}`} className="text-charcoal hover:text-gold-deep">{s.name}</Link>
                    {s.role && <span className="block text-xs text-charcoal/65">{s.role}</span>}
                    <SpecialtyChips tags={s.specialties} href={filterHref} className="mt-1" />
                  </td>
                  <td data-label={t("contact")} className={`${CARD_TD} text-charcoal/75 [overflow-wrap:anywhere]`}>{s.phone || s.whatsapp || s.email ? <ContactLinks phone={s.phone} whatsapp={s.whatsapp} email={s.email} /> : t("none")}</td>
                  <td data-label={t("lots")} className={`${CARD_TD} text-charcoal/75`}>{s.lots.length}</td>
                  <td data-label={t("bought")} className={`${CARD_TD} tabular-nums text-charcoal lg:text-right`}>{moneyByCurrency(balances.map((b) => ({ amount: b.total, currency: b.currency })))}</td>
                  <td data-label={t("youOwe")} className={`${CARD_TD} tabular-nums lg:text-right ${owed.length > 0 ? "text-red-700" : "text-charcoal/65"}`}>{owed.length > 0 ? moneyByCurrency(owed.map((b) => ({ amount: b.owed, currency: b.currency }))) : t("nothing")}</td>
                </tr>
              );
            })}
            {suppliers.length === 0 && (
              <tr className="max-lg:block"><td colSpan={5} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">{q || tag ? t("noMatch") : t("empty")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** A number typed the local way ("077 780 1607") finds the stored +94777801607. */
function samePhone(typed: string, ...numbers: (string | null)[]): boolean {
  const digits = typed.replace(/\D/g, "").replace(/^0+/, "");
  return digits.length >= 6 && /^[\d\s+()-]+$/.test(typed.trim()) && numbers.some((n) => !!n && n.replace(/\D/g, "").endsWith(digits));
}
