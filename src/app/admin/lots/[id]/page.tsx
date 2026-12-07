import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { BarChart } from "@/components/admin/charts/BarChart";
import { DeleteLot } from "@/components/admin/ledger/DeleteEntries";
import { ExpenseForm, ExpenseList, RemoveFromLotButton } from "@/components/admin/ledger/Expenses";
import { AttachListing, LotDialog } from "@/components/admin/ledger/LotForms";
import { CostRecovered, Panel, Stat } from "@/components/admin/ledger/Panel";
import { SalesTable } from "@/components/admin/ledger/SalesTable";
import { ListingStatusBadge } from "@/components/admin/ListingStatusField";
import { LinkButton } from "@/components/ui/Button";
import { LOT_INCLUDE, getExpenseTypes, resultOfLot } from "@/lib/trade";
import { expensesByType, ledgerDate, ledgerMoney, lotCode, netLineTotal, saleCode, toDateInput, todayInColombo } from "@/lib/trade-shared";

export default async function LotPage({ params }: PageProps<"/admin/lots/[id]">) {
  const { id } = await params;
  const [lot, expenseTypes] = await Promise.all([prisma.stockLot.findUnique({ where: { id }, include: LOT_INCLUDE }), getExpenseTypes()]);
  if (!lot) notFound();
  const r = resultOfLot(lot);
  const today = todayInColombo();
  const money = (v: number) => ledgerMoney(v, lot.currency);
  const store = lot.currency === "USD" ? "intl" : "lk";
  const onSales = r.expenses - lot.expenses.reduce((sum, e) => sum + e.amount, 0);
  const costs = [
    { label: lot.receivedFromSale ? "Agreed value" : "Purchase", value: lot.amount },
    ...expensesByType(lot.expenses.map((e) => ({ label: e.category, amount: e.amount }))),
    { label: "On its sales", value: onSales },
  ].filter((c) => c.value >= 0.01);

  return (
    <div className="max-w-5xl">
      <BackLink href="/admin/lots" label="Back to Lots" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="font-serif text-3xl text-charcoal [overflow-wrap:anywhere]">{lot.name}</h1>
        <LotDialog
          key={lot.updatedAt.getTime()}
          today={today}
          buttonLabel="Edit lot"
          initial={{ id: lot.id, name: lot.name, note: lot.note, amount: lot.amount, estimatedValue: lot.estimatedValue, currency: lot.currency, quantity: lot.quantity, acquiredAt: toDateInput(lot.acquiredAt), received: !!lot.receivedFromSale }}
        />
      </div>
      <p className="mt-2 text-sm text-charcoal/75">
        {lotCode(lot.number)} · {ledgerDate(lot.acquiredAt)}
        {lot.quantity && ` · ${lot.quantity} pcs`}
        {lot.receivedFromSale && <> · received on <Link href={`/admin/ledger/${lot.receivedFromSale.id}`} className="text-gold-deep underline">{saleCode(lot.receivedFromSale.number)}</Link></>}
      </p>
      {lot.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/75">{lot.note}</p>}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Profit so far" value={money(r.profit)} loss={r.profit < 0} hint={r.otherEarned ? `Plus ${ledgerMoney(r.otherEarned.amount, r.otherEarned.currency)} earned in the other currency` : undefined} />
        <Stat label="Earned" value={money(r.earned)} hint="Store and private sales" />
        <Stat label="Total cost" value={money(r.cost)} hint={r.costPerPiece !== null ? `${money(r.costPerPiece)} per piece` : undefined} />
        <Stat
          label="Estimated value"
          value={lot.estimatedValue === null ? "Not set" : money(lot.estimatedValue)}
          hint={lot.estimatedValue === null ? "Add it with Edit lot" : `${lot.quantity ? `${money(lot.estimatedValue / lot.quantity)} per piece · ` : ""}reference only`}
        />
        <Stat label="Still to list or sell" value={r.unlisted === null ? "Not known" : `${r.unlisted} pcs`} hint={r.unlisted === null ? "Set the lot's pieces to see this" : `${lot.items.length} listed · ${r.soldPrivately} sold privately`} />
      </div>

      <Panel className="mt-6" title="What it cost" hint={r.cost > 0 ? "The figure beside this is how much of the cost has been earned back." : undefined} action={r.cost > 0 && <CostRecovered cost={r.cost} earned={r.earned} />}>
        {costs.length > 0 ? <BarChart wide data={costs} valueLabel={money} /> : <p className="text-sm text-charcoal/65">No cost recorded.</p>}
      </Panel>

      <Panel className="mt-6" title="Expenses on this lot" hint="Travel, commission you paid, cutting and so on.">
        <ExpenseForm types={expenseTypes} today={today} lotId={lot.id} />
        <div className="mt-5">
          <ExpenseList expenses={lot.expenses.map((e) => ({ id: e.id, category: e.category, amount: e.amount, currency: e.currency, date: ledgerDate(e.spentAt), note: e.note }))} />
        </div>
      </Panel>

      <Panel
        className="mt-6"
        title="Listed from this lot"
        action={
          <div className="flex flex-wrap gap-2">
            <LinkButton href={`/admin/gems/new?lot=${lot.id}&market=${store}`} variant="gold" size="sm">Register a gem</LinkButton>
            <LinkButton href={`/admin/jewelry/new?lot=${lot.id}&market=${store}`} variant="outline" size="sm">Register jewelry</LinkButton>
          </div>
        }
      >
        <ul className="mb-4 divide-y divide-border-subtle">
          {lot.items.map((item) => {
            const listing = item.gemstone ?? item.jewelry;
            if (!listing) return null;
            const sold = listing.orderItems.map((line) => ledgerMoney(netLineTotal(line.lineTotal, line.order), line.order.currency));
            return (
              <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                <Link href={`/admin/${item.gemstone ? "gems" : "jewelry"}/${listing.id}`} className="min-w-0 flex-1 basis-48 text-charcoal hover:text-gold-deep">
                  {listing.name} <span className="text-xs text-charcoal/65">{listing.itemNumber}</span>
                </Link>
                <ListingStatusBadge status={listing.listingStatus} />
                <span className="text-charcoal/75">{sold.length > 0 ? `Sold for ${sold.join(", ")}` : "Not sold in the store"}</span>
                <RemoveFromLotButton type={item.gemstone ? "gemstone" : "jewelry"} listingId={listing.id} name={listing.name} />
              </li>
            );
          })}
          {lot.items.length === 0 && <li className="text-sm text-charcoal/65">Nothing listed from this lot yet.</li>}
        </ul>
        <AttachListing lotId={lot.id} />
      </Panel>

      <Panel className="mt-6" title="Private sales from this lot" action={<LinkButton href={`/admin/ledger/new?lot=${lot.id}`} variant="outline" size="sm">Record a sale</LinkButton>}>
        <SalesTable sales={lot.sales} empty="None yet." />
      </Panel>

      <div className="mt-6"><DeleteLot id={lot.id} code={lotCode(lot.number)} /></div>
    </div>
  );
}
