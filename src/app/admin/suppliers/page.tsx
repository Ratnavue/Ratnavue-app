import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { SupplierDialog } from "@/components/admin/ledger/SupplierForms";
import { CARD_FIRST, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { dealBalance, moneyByCurrency } from "@/lib/payments-shared";

export default async function SuppliersPage({ searchParams }: PageProps<"/admin/suppliers">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const contains = { contains: q, mode: "insensitive" as const };
  const suppliers = await prisma.supplier.findMany({
    where: q ? { OR: [{ name: contains }, { role: contains }, { phone: contains }, { email: contains }] } : {},
    orderBy: { name: "asc" },
    include: { lots: { include: { payments: { select: { amount: true } } } } },
  });

  return (
    <div>
      <BackLink href="/admin" label="Back to Dashboard" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">Suppliers</h1>
          <p className="mt-1 text-sm text-charcoal/65">The miners, dealers and brokers you buy from, and what you owe them.</p>
        </div>
        <SupplierDialog />
      </div>
      <div className="mt-4"><AdminSearchBox placeholder="Search by name, type or phone..." /></div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Lots</th>
              <th className="px-4 py-3 text-right">Bought</th>
              <th className="px-4 py-3 text-right">You owe</th>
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
                  </td>
                  <td data-label="Contact" className={`${CARD_TD} text-charcoal/75 [overflow-wrap:anywhere]`}>{[s.phone, s.email].filter(Boolean).join(" · ") || "None"}</td>
                  <td data-label="Lots" className={`${CARD_TD} text-charcoal/75`}>{s.lots.length}</td>
                  <td data-label="Bought" className={`${CARD_TD} tabular-nums text-charcoal lg:text-right`}>{moneyByCurrency(balances.map((b) => ({ amount: b.total, currency: b.currency })))}</td>
                  <td data-label="You owe" className={`${CARD_TD} tabular-nums lg:text-right ${owed.length > 0 ? "text-red-700" : "text-charcoal/65"}`}>{owed.length > 0 ? moneyByCurrency(owed.map((b) => ({ amount: b.owed, currency: b.currency }))) : "Nothing"}</td>
                </tr>
              );
            })}
            {suppliers.length === 0 && (
              <tr className="max-lg:block"><td colSpan={5} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">{q ? "No suppliers match that search." : "No suppliers yet. You can also add one while adding a lot."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
