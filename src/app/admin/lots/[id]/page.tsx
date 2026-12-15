import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { BarChart } from "@/components/admin/charts/BarChart";
import { DeleteLot } from "@/components/admin/ledger/DeleteEntries";
import { ExpenseForm, ExpenseList } from "@/components/admin/ledger/Expenses";
import { AttachListing, DeleteStockItem, LotDialog, RemoveListingStones, StockItemDialog } from "@/components/admin/ledger/LotForms";
import { CostRecovered, Panel, Stat } from "@/components/admin/ledger/Panel";
import { SALE_ROW, SalesTable } from "@/components/admin/ledger/SalesTable";
import { ListingStatusBadge } from "@/components/admin/ListingStatusField";
import { LinkButton } from "@/components/ui/Button";
import { CARD_FIRST, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_TD_ACTIONS, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { getStockBook } from "@/lib/stock";
import { formatQuantities, formatQuantity } from "@/lib/stock-shared";
import { PaymentsPanel } from "@/components/admin/ledger/PaymentsPanel";
import { ItemNotes } from "@/components/admin/ledger/ItemRecords";
import { IMPORT_COSTS, stageLabel } from "@/lib/payments-shared";
import { withCostGroup } from "@/lib/cost-types-shared";
import { getExpenseTypes, getLatestRates, getSupplierOptions } from "@/lib/trade";
import { expenseRow, expensesByType, foreignNote, ledgerDate, ledgerMoney, lotCode, netLineTotal, saleCode, toDateInput, todayInColombo } from "@/lib/trade-shared";

export default async function LotPage({ params }: PageProps<"/admin/lots/[id]">) {
  const { id } = await params;
  const [book, expenseTypes, latestRates, suppliers, sales] = await Promise.all([
    getStockBook(),
    getExpenseTypes(),
    getLatestRates(),
    getSupplierOptions(),
    prisma.tradeSale.findMany({ where: { stockUses: { some: { item: { lotId: id } } } }, orderBy: { soldAt: "desc" }, include: SALE_ROW }),
  ]);
  const lot = book.lots.find((l) => l.id === id);
  if (!lot) notFound();
  const r = lot.result;
  const items = lot.stockItems;
  const listed = items.flatMap((item) => item.uses.flatMap((use) => {
    const listing = use.gemstone ?? use.jewelry;
    return listing ? [{ item, use, listing }] : [];
  }));
  const today = todayInColombo();
  const money = (v: number) => ledgerMoney(v, lot.currency);
  const store = lot.currency === "USD" ? "intl" : "lk";
  const costs = [
    { label: lot.receivedFromSale ? "Agreed value" : "Purchase", value: lot.amount },
    ...expensesByType(lot.expenses.map((e) => ({ label: e.category, amount: e.amount }))),
  ].filter((c) => c.value >= 0.01);

  return (
    <div className="max-w-5xl">
      <BackLink href="/admin/lots" label="Back to Lots" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="font-serif text-3xl text-charcoal [overflow-wrap:anywhere]">{lot.name}</h1>
        <LotDialog
          key={lot.updatedAt.getTime()}
          today={today}
          latestRates={latestRates}
          suppliers={suppliers}
          buttonLabel="Edit lot"
          initial={{ id: lot.id, name: lot.name, note: lot.note, amount: lot.foreignAmount ?? lot.amount, currency: lot.foreignCurrency ?? lot.currency, exchangeRate: lot.exchangeRate, estimatedValue: lot.estimatedValue, acquiredAt: toDateInput(lot.acquiredAt), received: !!lot.receivedFromSale, supplierId: lot.supplierId, shipmentStage: lot.shipmentStage, trackingNo: lot.trackingNo, expectedOn: lot.expectedOn && toDateInput(lot.expectedOn) }}
        />
      </div>
      <p className="mt-2 text-sm text-charcoal/75">
        {lotCode(lot.number)} · {ledgerDate(lot.acquiredAt)}
        {items.length > 0 && ` · ${formatQuantities(items)}`}
        {lot.receivedFromSale && <> · received on <Link href={`/admin/ledger/${lot.receivedFromSale.id}`} className="text-gold-deep underline">{saleCode(lot.receivedFromSale.number)}</Link></>}
        {lot.supplier && <> · from <Link href={`/admin/suppliers/${lot.supplier.id}`} className="text-gold-deep underline">{lot.supplier.name}</Link></>}
      </p>
      {stageLabel(lot.shipmentStage) && (
        <p className="mt-1 text-sm text-charcoal/75">{[`Shipment: ${stageLabel(lot.shipmentStage)}`, lot.trackingNo && `tracking ${lot.trackingNo}`, lot.expectedOn && lot.shipmentStage !== "arrived" && `expected ${ledgerDate(lot.expectedOn)}`].filter(Boolean).join(" · ")}</p>
      )}
      {lot.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/75">{lot.note}</p>}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Profit so far" value={money(r.profit)} loss={r.profit < 0} hint={r.otherEarned ? `Plus ${ledgerMoney(r.otherEarned.amount, r.otherEarned.currency)} earned in the other currency` : undefined} />
        <Stat label="Earned" value={money(r.earned)} hint="Store and private sales, after their own costs" />
        <Stat label="Total cost" value={money(r.cost)} hint={foreignNote(lot) ? `Paid ${foreignNote(lot)}` : undefined} />
        <Stat label="Estimated value" value={lot.estimatedValue === null ? "Not set" : money(lot.estimatedValue)} hint={lot.estimatedValue === null ? "Add it with Edit lot" : "Reference only"} />
        <Stat
          label="Still to list or sell"
          value={items.length === 0 ? "Not known" : formatQuantities(items.map((i) => ({ quantity: i.left, unit: i.unit })))}
          hint={items.length === 0 ? "Add the stones to see this" : undefined}
        />
      </div>

      <Panel className="mt-6" title="Stones in this lot" hint="What you list, set in jewelry or sell privately comes off what's left." action={<StockItemDialog key={items.length} lotId={lot.id} currency={lot.currency} />}>
        {items.length === 0 ? (
          <p className="text-sm text-charcoal/65">Nothing added yet. Add each kind of stone with its pieces or carats.</p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className={CARD_TABLE}>
              <thead className={CARD_THEAD}>
                <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
                  <th className="px-4 py-3">Stones</th>
                  <th className="px-4 py-3">Left</th>
                  <th className="px-4 py-3 text-right">Actual cost</th>
                  <th className="px-4 py-3 text-right">Best price</th>
                  <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className={CARD_TBODY}>
                {items.map((item) => {
                  const per = item.unit === "CT" ? "per ct" : "per pc";
                  return (
                    <tr key={item.id} className={CARD_TR}>
                      <td className={`${CARD_FIRST} text-charcoal`}>{item.name}</td>
                      <td data-label="Left" className={`${CARD_TD} whitespace-nowrap text-charcoal`}><span>{formatQuantity(item.left, item.unit)} <span className="text-xs text-charcoal/65">of {formatQuantity(item.quantity, item.unit)}</span>{item.outs.length > 0 && <Link href="/admin/stones-out" className="block text-xs text-gold-deep underline">{`${formatQuantity(item.outs.reduce((n, o) => n + (o.quantity ?? 0), 0), item.unit)} out`}</Link>}</span></td>
                      <td data-label="Actual cost" className={`${CARD_TD} whitespace-nowrap tabular-nums text-charcoal lg:text-right`}>{item.unitCost === null ? <span className="text-charcoal/65">Add item costs</span> : `${money(item.unitCost)} ${per}`}</td>
                      <td data-label="Best price" className={`${CARD_TD} whitespace-nowrap tabular-nums text-charcoal lg:text-right`}>
                        {item.topPrice === null ? <span className="text-charcoal/65">Not sold yet</span> : `${money(item.topPrice)} ${per}`}
                        {item.topFrom === "estimate" && <span className="text-xs text-charcoal/65"> (estimate)</span>}
                      </td>
                      <td className={CARD_TD_ACTIONS}>
                        <span className="flex flex-wrap gap-x-3 gap-y-1 lg:justify-end">
                          {item.left > 0 && (
                            <>
                              <Link href={`/admin/gems/new?item=${item.id}&market=${store}`} className="text-xs text-gold-deep underline">List as gem</Link>
                              <Link href={`/admin/jewelry/new?item=${item.id}&market=${store}`} className="text-xs text-gold-deep underline">Use in jewelry</Link>
                              <Link href={`/admin/ledger/new?item=${item.id}`} className="text-xs text-gold-deep underline">Sell privately</Link>
                            </>
                          )}
                          <StockItemDialog
                            key={[item.name, item.unit, item.quantity, item.cost, item.estimatedValue, item.left].join()}
                            lotId={lot.id}
                            currency={lot.currency}
                            initial={{ id: item.id, name: item.name, unit: item.unit, quantity: item.quantity, cost: item.cost, estimatedValue: item.estimatedValue, used: item.uses.reduce((n, u) => n + u.quantity, 0) }}
                          />
                          {item.uses.length === 0 && <DeleteStockItem id={item.id} name={item.name} />}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel className="mt-6" title="What it cost" hint={r.cost > 0 ? "The figure beside this is how much of the cost has been earned back." : undefined} action={r.cost > 0 && <CostRecovered cost={r.cost} earned={r.earned} />}>
        {costs.length > 0 ? <BarChart wide data={costs} valueLabel={money} /> : <p className="text-sm text-charcoal/65">No cost recorded.</p>}
      </Panel>

      {!lot.receivedFromSale && lot.amount > 0 && <PaymentsPanel kind="lot" deal={lot} today={today} />}

      <Panel className="mt-6" title="Expenses on this lot" hint="Shipping, customs, travel, cutting and so on. They're part of what each stone cost.">
        <ExpenseForm types={lot.shipmentStage ? withCostGroup(expenseTypes, { group: "Import", names: IMPORT_COSTS }) : expenseTypes} today={today} lotId={lot.id} />
        <div className="mt-5">
          <ExpenseList expenses={lot.expenses.map((e) => expenseRow(e))} types={expenseTypes} />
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
          {listed.map(({ item, use, listing }) => {
            const sold = listing.orderItems.map((line) => ledgerMoney(netLineTotal(line.lineTotal, line.order), line.order.currency));
            return (
              <li key={use.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                <Link href={`/admin/${use.gemstone ? "gems" : "jewelry"}/${listing.id}`} className="min-w-0 flex-1 basis-48 text-charcoal hover:text-gold-deep">
                  {listing.name} <span className="text-xs text-charcoal/65">{listing.itemNumber}</span>
                </Link>
                <span className="text-charcoal/75">{formatQuantity(use.quantity, item.unit)} {items.length > 1 && item.name}</span>
                <ListingStatusBadge status={listing.listingStatus} />
                <span className="text-charcoal/75">{sold.length > 0 ? `Sold for ${sold.join(", ")}` : "Not sold in the store"}</span>
                <RemoveListingStones useId={use.id} name={listing.name} />
              </li>
            );
          })}
          {listed.length === 0 && <li className="text-sm text-charcoal/65">Nothing listed from this lot yet.</li>}
        </ul>
        <AttachListing items={items.filter((i) => i.left > 0)} />
      </Panel>

      <Panel className="mt-6" title="Private sales from this lot" action={<LinkButton href={`/admin/ledger/new?lot=${lot.id}`} variant="outline" size="sm">Record a sale</LinkButton>}>
        <SalesTable sales={sales} empty="None yet." />
      </Panel>

      <ItemNotes owner={{ lotId: lot.id }} />

      <div className="mt-6"><DeleteLot id={lot.id} code={lotCode(lot.number)} /></div>
    </div>
  );
}
