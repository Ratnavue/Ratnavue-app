import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { BalanceBadge } from "@/components/admin/ledger/BalanceBadge";
import { LotDialog } from "@/components/admin/ledger/LotForms";
import { Panel, Stat } from "@/components/admin/ledger/Panel";
import { PaymentDialog } from "@/components/admin/ledger/Payments";
import { DeleteSupplier, SupplierDialog } from "@/components/admin/ledger/SupplierForms";
import { SpecialtyChips } from "@/components/admin/SpecialtyChips";
import { getKnownSpecialties } from "@/lib/suppliers";
import { dealBalance, dealMoney, dueStatus, methodLabel, moneyByCurrency } from "@/lib/payments-shared";
import { getStockBook } from "@/lib/stock";
import { getLatestRates, getSupplierOptions } from "@/lib/trade";
import { ledgerDate, ledgerMoney, lotCode, todayInColombo } from "@/lib/trade-shared";

export default async function SupplierPage({ params }: PageProps<"/admin/suppliers/[id]">) {
  const { id } = await params;
  const [supplier, book, latestRates, suppliers, known] = await Promise.all([prisma.supplier.findUnique({ where: { id } }), getStockBook(), getLatestRates(), getSupplierOptions(), getKnownSpecialties()]);
  if (!supplier) notFound();
  const today = todayInColombo();
  const lots = book.lots.filter((l) => l.supplierId === id).map((lot) => ({ lot, balance: dealBalance(lot) }));
  const payments = lots.flatMap(({ lot, balance }) => lot.payments.map((p) => ({ ...p, lot, currency: balance.currency }))).sort((a, b) => b.paidOn.getTime() - a.paidOn.getTime());
  const sum = (key: "total" | "paid" | "owed") => moneyByCurrency(lots.map(({ balance }) => ({ amount: balance[key], currency: balance.currency })));

  return (
    <div className="max-w-5xl">
      <BackLink href="/admin/suppliers" label="Back to Suppliers" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="font-serif text-3xl text-charcoal [overflow-wrap:anywhere]">{supplier.name}</h1>
        <SupplierDialog key={supplier.updatedAt.getTime()} initial={supplier} knownSpecialties={known.map((k) => k.tag)} />
      </div>
      <p className="mt-2 text-sm text-charcoal/75 [overflow-wrap:anywhere]">{[supplier.role, supplier.phone, supplier.email, supplier.address].filter(Boolean).join(" · ") || "No contact details"}</p>
      <SpecialtyChips tags={supplier.specialties} href={(tag) => `/admin/suppliers?${new URLSearchParams({ tag })}`} className="mt-2" />
      {supplier.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/75">{supplier.note}</p>}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="You owe" value={sum("owed")} loss={lots.some((l) => l.balance.owed > 0)} />
        <Stat label="Bought" value={sum("total")} hint={`${lots.length} ${lots.length === 1 ? "lot" : "lots"}`} />
        <Stat label="Paid" value={sum("paid")} />
        <Stat label="Profit on their lots" value={moneyByCurrency(lots.map(({ lot }) => ({ amount: lot.result.profit, currency: lot.currency })))} hint="So far, after all costs" />
      </div>

      <Panel className="mt-6" title="Lots from them" action={<LotDialog today={today} latestRates={latestRates} suppliers={suppliers} defaultSupplierId={supplier.id} buttonLabel="Add a lot" />}>
        <ul className="divide-y divide-border-subtle">
          {lots.map(({ lot, balance }) => {
            const due = balance.owed > 0 ? dueStatus(lot.dueOn, today) : null;
            return (
              <li key={lot.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
                <Link href={`/admin/lots/${lot.id}`} className="min-w-0 flex-1 basis-48 text-charcoal hover:text-gold-deep">
                  {lot.name}
                  <span className="block text-xs text-charcoal/65">{`${lotCode(lot.number)} · ${ledgerDate(lot.acquiredAt)} · ${dealMoney(balance.total, balance.currency)} · profit so far ${ledgerMoney(lot.result.profit, lot.currency)}`}</span>
                </Link>
                <BalanceBadge state={balance.state} />
                {balance.owed > 0 && <span className="text-charcoal">{dealMoney(balance.owed, balance.currency)} owed{due && <span className={due.late ? "text-red-700" : "text-charcoal/65"}> · {due.label}</span>}</span>}
                {balance.owed > 0 && <PaymentDialog key={balance.owed} variant="outline" buttonLabel="Pay" title={`Pay for ${lot.name}`} deal={{ kind: "lot", id: lot.id, owed: balance.owed, currency: balance.currency }} today={today} />}
              </li>
            );
          })}
          {lots.length === 0 && <li className="text-sm text-charcoal/65">None yet. For a lot you already have, open it and choose this supplier with Edit lot.</li>}
        </ul>
      </Panel>

      <Panel className="mt-6" title="Payments to them" hint="On lots you pay in parts.">
        <ul className="divide-y divide-border-subtle">
          {payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm">
              <span className="tabular-nums text-charcoal">{dealMoney(p.amount, p.currency)}</span>
              <span className="min-w-0 flex-1 text-xs text-charcoal/65">{[ledgerDate(p.paidOn), methodLabel(p.method), p.reference, p.note].filter(Boolean).join(" · ")}</span>
              {p.fileKey && <a href={`/admin/files/payment/${p.id}`} target="_blank" rel="noreferrer" className="text-xs text-gold-deep underline">Open slip</a>}
              <Link href={`/admin/lots/${p.lot.id}`} className="text-xs text-gold-deep underline">{lotCode(p.lot.number)}</Link>
            </li>
          ))}
          {payments.length === 0 && <li className="text-sm text-charcoal/65">None recorded.</li>}
        </ul>
      </Panel>

      {lots.length === 0 && <div className="mt-6"><DeleteSupplier id={supplier.id} name={supplier.name} /></div>}
    </div>
  );
}
