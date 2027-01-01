import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { sweepStaleCardOrders } from "@/lib/stale-card-orders";
import { auth } from "@/lib/auth";
import { orderScopeFor } from "@/lib/rbac";
import { Badge } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";
import { OrderActions } from "@/components/admin/OrderActions";
import { ShipOrderForm } from "@/components/admin/ShipOrderForm";
import { MarkDeliveredButton } from "@/components/admin/MarkDeliveredButton";
import { MarkHandedOverButton } from "@/components/admin/MarkHandedOverButton";
import { OrderShipSelection, OrderShipBar, OrderRowCheckbox, OrderSelectAll } from "@/components/admin/OrderBulkShip";
import { OrderPanelButton, OrderPanelDrawer } from "@/components/admin/OrderPanel";
import { CartContentForm } from "@/components/admin/CartContentForm";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { Button } from "@/components/ui/Button";
import { getPageContent, DEFAULT_LK_PAYMENTS_CONTENT, LK_PAYMENTS_KEY } from "@/lib/page-content";
import { formatPrice } from "@/lib/utils";
import { CARD_TABLE, CARD_THEAD, CARD_TBODY, CARD_TR, CARD_TD, CARD_FIRST, CARD_SECOND, CARD_TD_ACTIONS } from "@/components/admin/responsive-table";
import { cn } from "@/lib/utils";
import { ORDER_STATUS_STYLES } from "@/components/admin/order-status";

const STATUSES = ["PENDING_PAYMENT", "PAID", "SHIPPED", "DELIVERED", "PAYMENT_FAILED", "CANCELLED", "PAYMENT_REVERSED"];
const PAGE_SIZE = 20;


export default async function AdminOrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : undefined;
  const page = Math.max(1, Number(sp.page) || 1);

  const [session, t, locale] = await Promise.all([auth(), getTranslations("admin"), getLocale()]);
  const method = (m: string) => (t.has(`paymentMethod.${m}`) ? t(`paymentMethod.${m}`) : m);
  const statusLabel = (s: string) => (t.has(`orderStatus.${s}`) ? t(`orderStatus.${s}`) : s.replaceAll("_", " "));
  const isStaff = session?.user?.role === "STAFF";
  const staffScope = session?.user?.staffMarketScope ?? null;

  let market = sp.market === "lk" ? "lk" : sp.market === "intl" ? "intl" : undefined;
  // A staff member never sees an order outside their own scope, regardless
  // of what the query string asks for — re-checked here, not just hidden
  // in the UI (see requireMarketAccess for the matching per-action
  // check on every staff-permitted mutation).
  if (isStaff && staffScope !== "both") {
    market = (staffScope as "intl" | "lk" | undefined) ?? "intl";
  }
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  // Which orders they may see at all: for a staff member with only their
  // own promoter orders, just the sales credited to them.
  const scope = session?.user ? await orderScopeFor(session.user) : null;
  const where = {
    ...(scope ?? { id: "__none__" }),
    ...(status ? { status: status as never } : {}),
    ...(market ? { market } : {}),
    ...(q ? { OR: [{ orderNumber: { contains: q, mode: "insensitive" as const } }, { user: { email: { contains: q, mode: "insensitive" as const } } }] } : {}),
  };
  // Abandoned card checkouts drop out of "awaiting payment" (lib/stale-card-orders.ts).
  await sweepStaleCardOrders();
  const [orders, total, lkPayments] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { user: true },
    }),
    prisma.order.count({ where }),
    getPageContent(LK_PAYMENTS_KEY, DEFAULT_LK_PAYMENTS_CONTENT),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // Paid and with an address: the rows that can be ticked and shipped together.
  const canShipRow = (o: (typeof orders)[number]) => o.status === "PAID" && !o.needsShippingDetails;
  const shippable = orders.filter(canShipRow).map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    customer: o.user?.email ?? (o.shipName.trim() || t("orders.list.nameNotGiven")),
    shipTo: `${o.shipCity}, ${o.shipCountry}`,
  }));

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{isStaff ? t("orders.list.titleStaff") : t("orders.list.title")}</h1>
          <p className="mt-1 text-sm text-charcoal/60">
            {isStaff ? t("orders.list.introStaff") : t("orders.list.intro")}
          </p>
        </div>
        {!isStaff && (
          <Link href="/admin/orders/manual/new" className="shrink-0">
            <Button type="button" variant="outline" size="sm">{t("orders.list.recordManualSale")}</Button>
          </Link>
        )}
      </div>

      {!isStaff && (
        <div className="mt-6">
          <CartContentForm variant="lk" initialInstructions={lkPayments.wireTransferInstructions} />
        </div>
      )}

      <div className="mt-6">
        <AdminSearchBox placeholder={t("orders.list.search")} />
      </div>

      {(!isStaff || staffScope === "both") && (
      <div className="mt-4 flex flex-wrap gap-2">
        {([[t("store.all"), undefined], [t("store.intl"), "intl"], [t("store.lk"), "lk"]] as const).map(([label, value]) => (
          <Link
            key={label}
            href={`/admin/orders?${new URLSearchParams({ ...(status ? { status } : {}), ...(value ? { market: value } : {}), ...(q ? { q } : {}) }).toString()}`}
            className={cn("rounded-full border px-3 py-1 text-xs", market === value ? "border-gold-deep bg-gold/20 text-charcoal" : "border-border-subtle text-charcoal/70")}
          >
            {label}
          </Link>
        ))}
      </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          href={`/admin/orders?${new URLSearchParams({ ...(market ? { market } : {}), ...(q ? { q } : {}) }).toString()}`}
          className={cn("rounded-full border px-3 py-1 text-xs", !status ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/70")}
        >
          {t("orders.list.allStatuses")}
        </Link>
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/admin/orders?${new URLSearchParams({ status: s, ...(market ? { market } : {}), ...(q ? { q } : {}) }).toString()}`}
            className={cn("rounded-full border px-3 py-1 text-xs", status === s ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/70")}
          >
            {statusLabel(s)}
          </Link>
        ))}
      </div>

      <OrderShipSelection items={shippable}>
      <OrderShipBar />
      <OrderPanelDrawer ids={orders.map((o) => o.id)} />
      <div className="mt-6 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">
                <span className="inline-flex items-center gap-2">
                  <OrderSelectAll />
                  {t("orders.list.col.order")}
                </span>
              </th>
              <th className="px-4 py-3">{t("orders.list.col.customer")}</th>
              <th className="px-4 py-3">{t("orders.list.col.store")}</th>
              <th className="px-4 py-3">{t("orders.list.col.payment")}</th>
              <th className="px-4 py-3">{t("orders.list.col.total")}</th>
              <th className="px-4 py-3">{t("orders.list.col.shipTo")}</th>
              <th className="px-4 py-3">{t("orders.list.col.placed")}</th>
              <th className="px-4 py-3">{t("orders.list.col.status")}</th>
              <th className="px-4 py-3">{t("orders.list.col.actions")}</th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {orders.map((o) => (
              <tr key={o.id} className={CARD_TR}>
                <td className={`${CARD_FIRST} font-mono text-charcoal`}>
                  <span className="inline-flex items-center gap-1.5 align-middle">
                    {canShipRow(o) && <OrderRowCheckbox id={o.id} orderNumber={o.orderNumber} />}
                    <Link href={`/admin/orders/${o.id}`} className="whitespace-nowrap hover:text-gold-deep hover:underline">{o.orderNumber}</Link>
                    <OrderPanelButton id={o.id} orderNumber={o.orderNumber} />
                  </span>
                  {(o.quoteRequestId || o.sourcingRequestId) && (
                    <span className="ml-2 rounded-full border border-border-subtle px-2 py-0.5 font-sans text-[10px] uppercase tracking-wide text-charcoal/55">
                      {o.quoteRequestId ? t("orders.badge.quote") : t("orders.badge.sourcing")}
                    </span>
                  )}
                  {o.manualSale && (
                    <span className="ml-2 rounded-full border border-sapphire-soft/30 bg-sapphire-soft/15 px-2 py-0.5 font-sans text-[10px] uppercase tracking-wide text-sapphire">
                      {t("orders.badge.manualSale")}
                    </span>
                  )}
                  {o.shippingToBeArranged && (
                    <span className="ml-2 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 font-sans text-[10px] uppercase tracking-wide text-amber-800">
                      {t("orders.badge.shippingTbd")}
                    </span>
                  )}
                  {o.needsPointsApproval && (
                    <span className="ml-2 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 font-sans text-[10px] uppercase tracking-wide text-amber-800">
                      {t("orders.badge.needsPoints")}
                    </span>
                  )}
                </td>
                <td data-label={t("orders.list.col.customer")} className={`${CARD_TD} text-charcoal/70 max-lg:flex-col max-lg:items-start max-lg:gap-0 max-lg:text-left max-lg:[overflow-wrap:anywhere]`}>{o.user ? o.user.email : <span className="text-charcoal/60">{t("orders.list.walkIn", { name: o.shipName.trim() || t("orders.list.nameNotGiven") })}</span>}</td>
                <td data-label={t("orders.list.col.store")} className={`${CARD_TD} text-charcoal/70`}>{o.market === "lk" ? t("store.lk") : t("store.intl")}</td>
                <td data-label={t("orders.list.col.payment")} className={`${CARD_TD} text-charcoal/70`}>{method(o.paymentMethod)}</td>
                <td data-label={t("orders.list.col.total")} className={`${CARD_TD} text-charcoal/70`}>{formatPrice(o.total, o.currency === "LKR" ? "LKR" : "USD")}{o.currency === "LKR" ? "" : ` ${o.currency}`}</td>
                <td data-label={t("orders.list.col.shipTo")} className={`${CARD_TD} text-charcoal/70`}>{o.needsShippingDetails ? "—" : `${o.shipCity}, ${o.shipCountry}`}</td>
                <td data-label={t("orders.list.col.placed")} className={`${CARD_TD} text-charcoal/70`}>{o.createdAt.toLocaleDateString(locale)}</td>
                <td data-label={t("orders.list.col.status")} className={CARD_SECOND}><Badge className={ORDER_STATUS_STYLES[o.status] ?? ""}>{statusLabel(o.status)}</Badge></td>
                <td className={CARD_TD_ACTIONS}>
                  {o.needsShippingDetails && <p className="text-xs text-charcoal/60">{t("orders.list.awaitingShipping")}</p>}
                  {o.status === "PENDING_PAYMENT" && o.paymentMethod === "WIRE_TRANSFER" && (!o.needsShippingDetails || !isStaff) && <OrderActions orderId={o.id} orderNumber={o.orderNumber} canCancel={!isStaff} canMarkPaid={!o.needsShippingDetails} />}
                  {!o.needsShippingDetails && o.status === "PAID" && <ShipOrderForm orderId={o.id} orderNumber={o.orderNumber} />}
                  {/* Handed over in person (a walk-in sale, a collection): straight to Delivered. */}
                  {o.status === "PAID" && o.paymentMethod !== "COD" && (
                    <div className="mt-1.5">
                      <MarkHandedOverButton orderId={o.id} orderNumber={o.orderNumber} variant={o.manualSale || !o.userId ? "gold" : "outline"} />
                    </div>
                  )}
                  {!isStaff && o.status === "SHIPPED" && (
                    <div className="space-y-1">
                      <p className="text-xs text-charcoal/60">{o.carrier} · {o.trackingNumber}</p>
                      <MarkDeliveredButton orderId={o.id} orderNumber={o.orderNumber} />
                    </div>
                  )}
                  {isStaff && o.status === "SHIPPED" && (
                    <p className="text-xs text-charcoal/60">{o.carrier} · {o.trackingNumber}</p>
                  )}
                  {o.status === "DELIVERED" && o.deliveredAt && (
                    <p className="text-xs text-charcoal/60">{t("orders.list.delivered", { date: o.deliveredAt.toLocaleDateString(locale) })}</p>
                  )}
                  {o.status === "PAID" && (
                    <p className="mt-1 text-xs">
                      <Link href={`/admin/orders/${o.id}`} className="text-red-700 underline">{t("orders.list.revert")}</Link>
                    </p>
                  )}
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr className="max-lg:block"><td colSpan={9} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">{t("orders.list.empty")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      </OrderShipSelection>

      <Pagination currentPage={page} totalPages={totalPages} searchParams={sp} />
    </div>
  );
}
