import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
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
import { IMPORT_COSTS, stageKey } from "@/lib/payments-shared";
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
  const [t, tc, locale] = await Promise.all([getTranslations("admin.ledger.lot"), getTranslations("admin.ledger.common"), getLocale()]);
  const stage = stageKey(lot.shipmentStage) && tc(`stage.${stageKey(lot.shipmentStage)}`);
  const money = (v: number) => ledgerMoney(v, lot.currency);
  const store = lot.currency === "USD" ? "intl" : "lk";
  const costs = [
    { label: lot.receivedFromSale ? t("agreedValue") : t("purchase"), value: lot.amount },
    ...expensesByType(lot.expenses.map((e) => ({ label: e.category, amount: e.amount }))),
  ].filter((c) => c.value >= 0.01);

  return (
    <div className="max-w-5xl">
      <BackLink href="/admin/lots" label={t("back")} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="font-serif text-3xl text-charcoal [overflow-wrap:anywhere]">{lot.name}</h1>
        <LotDialog
          key={lot.updatedAt.getTime()}
          today={today}
          latestRates={latestRates}
          suppliers={suppliers}
          buttonLabel={t("edit")}
          initial={{ id: lot.id, name: lot.name, note: lot.note, amount: lot.foreignAmount ?? lot.amount, currency: lot.foreignCurrency ?? lot.currency, exchangeRate: lot.exchangeRate, estimatedValue: lot.estimatedValue, acquiredAt: toDateInput(lot.acquiredAt), received: !!lot.receivedFromSale, supplierId: lot.supplierId, shipmentStage: lot.shipmentStage, trackingNo: lot.trackingNo, expectedOn: lot.expectedOn && toDateInput(lot.expectedOn) }}
        />
      </div>
      <p className="mt-2 text-sm text-charcoal/75">
        {lotCode(lot.number)} · {ledgerDate(lot.acquiredAt, locale)}
        {items.length > 0 && ` · ${formatQuantities(items)}`}
        {lot.receivedFromSale && <> · {t.rich("receivedOn", { code: saleCode(lot.receivedFromSale.number), link: (chunks) => <Link href={`/admin/ledger/${lot.receivedFromSale!.id}`} className="text-gold-deep underline">{chunks}</Link> })}</>}
        {lot.supplier && <> · {t.rich("from", { name: lot.supplier.name, link: (chunks) => <Link href={`/admin/suppliers/${lot.supplier!.id}`} className="text-gold-deep underline">{chunks}</Link> })}</>}
      </p>
      {stage && (
        <p className="mt-1 text-sm text-charcoal/75">{[t("shipment", { stage }), lot.trackingNo && t("tracking", { number: lot.trackingNo }), lot.expectedOn && lot.shipmentStage !== "arrived" && t("expected", { date: ledgerDate(lot.expectedOn, locale) })].filter(Boolean).join(" · ")}</p>
      )}
      {lot.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/75">{lot.note}</p>}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label={t("profitSoFar")} value={money(r.profit)} loss={r.profit < 0} hint={r.otherEarned ? t("otherCurrency", { amount: ledgerMoney(r.otherEarned.amount, r.otherEarned.currency) }) : undefined} />
        <Stat label={t("earned")} value={money(r.earned)} hint={t("earnedHint")} />
        <Stat label={t("totalCost")} value={money(r.cost)} hint={foreignNote(lot) ? t("paid", { note: foreignNote(lot)! }) : undefined} />
        <Stat label={t("estimatedValue")} value={lot.estimatedValue === null ? t("notSet") : money(lot.estimatedValue)} hint={lot.estimatedValue === null ? t("addWithEdit") : t("referenceOnly")} />
        <Stat
          label={t("stillToSell")}
          value={items.length === 0 ? t("notKnown") : formatQuantities(items.map((i) => ({ quantity: i.left, unit: i.unit })))}
          hint={items.length === 0 ? t("addStonesToSee") : undefined}
        />
      </div>

      <Panel className="mt-6" title={t("stonesTitle")} hint={t("stonesHint")} action={<StockItemDialog key={items.length} lotId={lot.id} currency={lot.currency} />}>
        {items.length === 0 ? (
          <p className="text-sm text-charcoal/65">{t("nothingAdded")}</p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className={CARD_TABLE}>
              <thead className={CARD_THEAD}>
                <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
                  <th className="px-4 py-3">{t("stones")}</th>
                  <th className="px-4 py-3">{t("left")}</th>
                  <th className="px-4 py-3 text-right">{t("actualCost")}</th>
                  <th className="px-4 py-3 text-right">{t("bestPrice")}</th>
                  <th className="px-4 py-3"><span className="sr-only">{t("actions")}</span></th>
                </tr>
              </thead>
              <tbody className={CARD_TBODY}>
                {items.map((item) => {
                  const per = item.unit === "CT" ? t("perCt") : t("perPc");
                  return (
                    <tr key={item.id} className={CARD_TR}>
                      <td className={`${CARD_FIRST} text-charcoal`}>{item.name}</td>
                      <td data-label={t("left")} className={`${CARD_TD} whitespace-nowrap text-charcoal`}><span>{formatQuantity(item.left, item.unit)} <span className="text-xs text-charcoal/65">{t("of", { total: formatQuantity(item.quantity, item.unit) })}</span>{item.outs.length > 0 && <Link href="/admin/stones-out" className="block text-xs text-gold-deep underline">{t("out", { quantity: formatQuantity(item.outs.reduce((n, o) => n + (o.quantity ?? 0), 0), item.unit) })}</Link>}</span></td>
                      <td data-label={t("actualCost")} className={`${CARD_TD} whitespace-nowrap tabular-nums text-charcoal lg:text-right`}>{item.unitCost === null ? <span className="text-charcoal/65">{t("addItemCosts")}</span> : `${money(item.unitCost)} ${per}`}</td>
                      <td data-label={t("bestPrice")} className={`${CARD_TD} whitespace-nowrap tabular-nums text-charcoal lg:text-right`}>
                        {item.topPrice === null ? <span className="text-charcoal/65">{t("notSold")}</span> : `${money(item.topPrice)} ${per}`}
                        {item.topFrom === "estimate" && <span className="text-xs text-charcoal/65"> {t("estimate")}</span>}
                      </td>
                      <td className={CARD_TD_ACTIONS}>
                        <span className="flex flex-wrap gap-x-3 gap-y-1 lg:justify-end">
                          {item.left > 0 && (
                            <>
                              <Link href={`/admin/gems/new?item=${item.id}&market=${store}`} className="text-xs text-gold-deep underline">{t("listGem")}</Link>
                              <Link href={`/admin/jewelry/new?item=${item.id}&market=${store}`} className="text-xs text-gold-deep underline">{t("useJewelry")}</Link>
                              <Link href={`/admin/ledger/new?item=${item.id}`} className="text-xs text-gold-deep underline">{t("sellPrivately")}</Link>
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

      <Panel className="mt-6" title={t("whatCost")} hint={r.cost > 0 ? t("whatCostHint") : undefined} action={r.cost > 0 && <CostRecovered cost={r.cost} earned={r.earned} />}>
        {costs.length > 0 ? <BarChart wide data={costs} valueLabel={money} /> : <p className="text-sm text-charcoal/65">{t("noCost")}</p>}
      </Panel>

      {!lot.receivedFromSale && lot.amount > 0 && <PaymentsPanel kind="lot" deal={lot} today={today} />}

      <Panel className="mt-6" title={t("expensesTitle")} hint={t("expensesHint")}>
        <ExpenseForm types={lot.shipmentStage ? withCostGroup(expenseTypes, { group: "Import", names: IMPORT_COSTS }) : expenseTypes} today={today} lotId={lot.id} />
        <div className="mt-5">
          <ExpenseList expenses={lot.expenses.map((e) => expenseRow(e))} types={expenseTypes} />
        </div>
      </Panel>

      <Panel
        className="mt-6"
        title={t("listedTitle")}
        action={
          <div className="flex flex-wrap gap-2">
            <LinkButton href={`/admin/gems/new?lot=${lot.id}&market=${store}`} variant="gold" size="sm">{t("registerGem")}</LinkButton>
            <LinkButton href={`/admin/jewelry/new?lot=${lot.id}&market=${store}`} variant="outline" size="sm">{t("registerJewelry")}</LinkButton>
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
                <span className="text-charcoal/75">{sold.length > 0 ? t("soldFor", { amounts: sold.join(", ") }) : t("notSoldStore")}</span>
                <RemoveListingStones useId={use.id} name={listing.name} />
              </li>
            );
          })}
          {listed.length === 0 && <li className="text-sm text-charcoal/65">{t("nothingListed")}</li>}
        </ul>
        <AttachListing items={items.filter((i) => i.left > 0)} />
      </Panel>

      <Panel className="mt-6" title={t("salesTitle")} action={<LinkButton href={`/admin/ledger/new?lot=${lot.id}`} variant="outline" size="sm">{t("recordSale")}</LinkButton>}>
        <SalesTable sales={sales} empty={t("noneYet")} />
      </Panel>

      <ItemNotes owner={{ lotId: lot.id }} />

      <div className="mt-6"><DeleteLot id={lot.id} code={lotCode(lot.number)} /></div>
    </div>
  );
}
