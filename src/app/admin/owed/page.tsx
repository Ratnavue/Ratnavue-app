import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { OwedList, type OwedRow } from "@/components/admin/ledger/OwedList";
import { Panel, Stat } from "@/components/admin/ledger/Panel";
import { moneyByCurrency } from "@/lib/payments-shared";
import { getOwedRows } from "@/lib/trade-payments";
import { todayInColombo } from "@/lib/trade-shared";

const total = (rows: OwedRow[]) => moneyByCurrency(rows.map((r) => ({ amount: Math.abs(r.deal.owed), currency: r.deal.currency })));

export default async function OwedPage() {
  const today = todayInColombo();
  const [{ toMe, toGiveBack, toSuppliers }, orders] = await Promise.all([getOwedRows(), prisma.order.count({ where: { status: "PENDING_PAYMENT" } })]);
  const late = (rows: OwedRow[]) => rows.filter((r) => r.dueOn && r.dueOn.getTime() < Date.parse(`${today}T00:00:00Z`));
  const iOwe = [...toSuppliers, ...toGiveBack];

  return (
    <div className="max-w-5xl">
      <BackLink href="/admin" label="Back to Dashboard" />
      <h1 className="font-serif text-3xl text-charcoal">Money Owed</h1>
      <p className="mt-1 max-w-prose text-sm text-charcoal/65">Private sales and lots that aren&apos;t fully paid. Mark one as &ldquo;Not fully paid yet&rdquo; when you record it, or on its own page.</p>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Owed to you" value={total(toMe)} />
        <Stat label="Of that, late" value={total(late(toMe))} loss={late(toMe).length > 0} />
        <Stat label="You owe" value={total(iOwe)} />
        <Stat label="Of that, late" value={total(late(iOwe))} loss={late(iOwe).length > 0} />
      </div>

      <Panel className="mt-6" title="Customers who owe you"><OwedList rows={toMe} today={today} empty="Nobody owes you anything." payLabel="They paid" /></Panel>
      <Panel className="mt-6" title="Suppliers you owe"><OwedList rows={toSuppliers} today={today} empty="You don't owe any supplier." payLabel="I paid" /></Panel>
      {toGiveBack.length > 0 && <Panel className="mt-6" title="Money to give back" hint="After a return or a changed price."><OwedList rows={toGiveBack} today={today} empty="" payLabel="Gave it back" /></Panel>}
      {orders > 0 && <p className="mt-6 text-sm text-charcoal/75">Online orders waiting for payment aren&apos;t included: <Link href="/admin/orders?status=PENDING_PAYMENT" className="text-gold-deep underline">{`see ${orders}`}</Link>.</p>}
    </div>
  );
}
