import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { ArtisanDialog } from "@/components/admin/ledger/MakingForms";
import { CARD_FIRST, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { moneyByCurrency } from "@/lib/payments-shared";
import { ledgerDate } from "@/lib/trade-shared";

export default async function MakersPage({ searchParams }: PageProps<"/admin/makers">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const contains = { contains: q, mode: "insensitive" as const };
  const makers = await prisma.artisan.findMany({
    where: q ? { OR: [{ name: contains }, { role: contains }, { phone: contains }, { email: contains }] } : {},
    orderBy: { name: "asc" },
    include: { expenses: { select: { amount: true, currency: true, spentAt: true } } },
  });

  return (
    <div>
      <BackLink href="/admin" label="Back to Dashboard" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">Makers &amp; Designers</h1>
          <p className="mt-1 text-sm text-charcoal/65">The jewelry makers, CAD designers, casters and polishers you pay, and what you&apos;ve paid them.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/making-costs" className="self-center text-sm text-gold-deep underline">Making costs</Link>
          <ArtisanDialog />
        </div>
      </div>
      <div className="mt-4"><AdminSearchBox placeholder="Search by name, work or phone..." /></div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">Maker</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Expenses</th>
              <th className="px-4 py-3">Last paid</th>
              <th className="px-4 py-3 text-right">Paid in all</th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {makers.map((m) => {
              const last = m.expenses.reduce<Date | null>((d, e) => (!d || e.spentAt > d ? e.spentAt : d), null);
              return (
                <tr key={m.id} className={CARD_TR}>
                  <td className={CARD_FIRST}>
                    <Link href={`/admin/makers/${m.id}`} className="text-charcoal hover:text-gold-deep">{m.name}</Link>
                    {m.role && <span className="block text-xs text-charcoal/65">{m.role}</span>}
                  </td>
                  <td data-label="Contact" className={`${CARD_TD} text-charcoal/75 [overflow-wrap:anywhere]`}>{[m.phone, m.email].filter(Boolean).join(" · ") || "None"}</td>
                  <td data-label="Expenses" className={`${CARD_TD} text-charcoal/75`}>{m.expenses.length}</td>
                  <td data-label="Last paid" className={`${CARD_TD} text-charcoal/75`}>{last ? ledgerDate(last) : "Never"}</td>
                  <td data-label="Paid in all" className={`${CARD_TD} tabular-nums text-charcoal lg:text-right`}>{m.expenses.length > 0 ? moneyByCurrency(m.expenses) : "Nothing"}</td>
                </tr>
              );
            })}
            {makers.length === 0 && (
              <tr className="max-lg:block"><td colSpan={5} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">{q ? "No makers match that search." : "No makers or designers yet."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
