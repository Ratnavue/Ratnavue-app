import { notFound } from "next/navigation";
import { canAccessOrder } from "@/lib/rbac";
import Image from "next/image";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { pollChatMessages } from "@/actions/chat";
import { Badge } from "@/components/ui/Badge";
import { BackLink } from "@/components/admin/BackLink";
import { OrderActions } from "@/components/admin/OrderActions";
import { ShipOrderForm } from "@/components/admin/ShipOrderForm";
import { MarkDeliveredButton } from "@/components/admin/MarkDeliveredButton";
import { MarkHandedOverButton } from "@/components/admin/MarkHandedOverButton";
import { ConfirmCodDepositButton } from "@/components/admin/ConfirmCodDepositButton";
import { MarkCodCollectedButton } from "@/components/admin/MarkCodCollectedButton";
import { CodDeliveryDetailsForm } from "@/components/admin/CodDeliveryDetailsForm";
import { ClearShippingToBeArrangedButton } from "@/components/admin/ClearShippingToBeArrangedButton";
import { ClearPointsApprovalButton } from "@/components/admin/ClearPointsApprovalButton";
import { RefundResolutionPanel } from "@/components/admin/RefundResolutionPanel";
import { RevertToUnpaidForm } from "@/components/admin/RevertToUnpaidForm";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { OrderPaymentsPanel } from "@/components/admin/OrderPaymentsPanel";
import { statusChangesFrom } from "@/lib/payments";
import { OrderExchangeRate } from "@/components/admin/ledger/OrderExchangeRate";
import { latestFxRates } from "@/lib/export-intel/rates";
import { formatPrice } from "@/lib/utils";
import { safeHref } from "@/lib/safe-url";

const STATUS_STYLES: Record<string, string> = {
  PENDING_PAYMENT: "bg-amber-50 text-amber-800 border-amber-200",
  PAID: "bg-emerald-50 text-emerald-800 border-emerald-200",
  SHIPPED: "bg-sapphire-soft/15 text-sapphire border-sapphire-soft/30",
  DELIVERED: "bg-gold-soft/25 text-charcoal border-gold/40",
  PAYMENT_FAILED: "bg-red-50 text-red-700 border-red-200",
  CANCELLED: "bg-charcoal/5 text-charcoal/60 border-charcoal/15",
  PAYMENT_REVERSED: "bg-red-50 text-red-700 border-red-200",
};

export default async function AdminOrderDetailPage({ params }: PageProps<"/admin/orders/[id]">) {
  const { id } = await params;
  const [order, session, t, locale] = await Promise.all([
    prisma.order.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, email: true, name: true, pointsBalance: true } },
        items: {
          include: {
            gemstone: { select: { name: true, slug: true, media: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } } },
            jewelry: { select: { name: true, slug: true, media: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } } },
          },
        },
        refundRequest: true,
        payments: { orderBy: { receivedAt: "asc" }, include: { recordedBy: { select: { name: true, email: true } } } },
      },
    }),
    auth(),
    getTranslations("admin"),
    getLocale(),
  ]);
  if (!order) notFound();
  const d = (key: string, values?: Record<string, string | number>) => t(`orders.detail.${key}`, values);

  // Same "not found" whether the id is wrong or just out of this staff
  // member's assigned market — never confirms an order exists but is out
  // of scope. requireMarketAccess (used by every staff-permitted
  // action on this page) makes the same check again server-side; this is
  // just what decides whether the page renders at all.
  const isStaff = session?.user?.role === "STAFF";
  // Their store, and for a staff member with only their own promoter
  // orders, one credited to them (requireOrderAccess checks it again on
  // every action).
  if (isStaff && !(session?.user && (await canAccessOrder(session.user, order)))) notFound();

  // A walk-in sale has no account, so no chat thread either.
  const initialMessages = order.userId ? await pollChatMessages("order", id) : [];
  const walkInName = order.shipName.trim() || d("nameNotGiven");
  const currency = order.currency === "LKR" ? "LKR" : "USD";

  const latestRate = !isStaff && currency === "USD" ? ((await latestFxRates()).get("LKR")?.rate ?? null) : null;

  return (
    <div>
      <BackLink href="/admin/orders" label={d("back")} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-mono text-2xl text-charcoal">{order.orderNumber}</h1>
          <p className="mt-1 text-sm text-charcoal/60">
            {order.user ? (
              <>
                <Link href={`/admin/customers/${order.user.id}`} className="hover:text-gold-deep hover:underline">
                  {order.user.name ?? order.user.email}
                </Link>{" "}
                · {order.user.email}
              </>
            ) : (
              <>{d("walkIn", { name: walkInName })}</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/admin/orders/${order.id}/thank-you-card`} className="mr-1 rounded-full border border-gold px-3 py-1 text-xs text-gold-deep hover:bg-gold/10">
            {d("thankYouCard")}
          </Link>
          {/* Changing the customer, prices or deleting lives on the Sales page
              (password-protected) — same rule as lib/sales.ts's SALE_WHERE. */}
          {!isStaff && (["PAID", "SHIPPED", "DELIVERED"].includes(order.status) || (order.manualSale && order.status !== "CANCELLED")) && (
            <Link href={`/admin/sales/${order.id}`} className="mr-1 rounded-full border border-charcoal/30 px-3 py-1 text-xs text-charcoal hover:border-charcoal">
              {d("editSale")}
            </Link>
          )}
          {order.manualSale && (
            <Badge className="border-sapphire-soft/30 bg-sapphire-soft/15 text-sapphire">{t("orders.badge.manualSale")}</Badge>
          )}
          {order.needsPointsApproval && (
            <Badge className="border-amber-300 bg-amber-50 text-amber-800">{t("orders.badge.needsPoints")}</Badge>
          )}
          <Badge className={STATUS_STYLES[order.status] ?? ""}>{t.has(`orderStatus.${order.status}`) ? t(`orderStatus.${order.status}`) : order.status.replaceAll("_", " ")}</Badge>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <p className="border-b border-border-subtle px-5 py-3 text-xs font-medium uppercase tracking-wide text-charcoal/65">{d("items")}</p>
            <div className="divide-y divide-border-subtle px-5">
              {order.items.map((item) => {
                const product = item.gemstone ?? item.jewelry;
                const image = product?.media[0]?.url;
                return (
                  <div key={item.id} className="flex items-center gap-4 py-4">
                    <span className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-ivory-soft">
                      {image && <Image src={image} alt="" fill sizes="64px" className="object-cover" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-charcoal">{item.label}</p>
                      <p className="mt-0.5 text-xs text-charcoal/60">{formatPrice(item.unitPrice, currency)} × {item.quantity}</p>
                    </div>
                    <p className="shrink-0 text-sm text-charcoal">{formatPrice(item.lineTotal, currency)}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <OrderPaymentsPanel
            orderId={order.id}
            orderNumber={order.orderNumber}
            currency={currency}
            total={order.total}
            status={order.status}
            defaultMethod={order.paymentMethod}
            isAdmin={!isStaff}
            statusTargets={statusChangesFrom(order.status)}
            payments={order.payments.map((pay) => ({
              id: pay.id,
              amount: pay.amount,
              method: pay.method,
              reference: pay.reference,
              note: pay.note,
              receivedAt: pay.receivedAt.toISOString(),
              recordedByName: pay.recordedBy ? (pay.recordedBy.name ?? pay.recordedBy.email) : null,
              movedFromOrderNumber: pay.movedFromOrderNumber,
            }))}
          />

          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{d("shippingAddress")}</p>
            {order.needsShippingDetails ? (
              <p className="mt-2 text-sm text-charcoal/60">{d("awaitingShipping")}</p>
            ) : (
              <address className="mt-2 text-sm not-italic leading-relaxed text-charcoal/80">
                {order.shipName}
                <br />
                {order.shipAddressLine1}
                {order.shipAddressLine2 && (
                  <>
                    <br />
                    {order.shipAddressLine2}
                  </>
                )}
                <br />
                {order.shipCity}
                {order.shipPostalCode ? ` ${order.shipPostalCode}` : ""}
                <br />
                {order.shipCountry}
                <br />
                {order.shipPhone}
              </address>
            )}
          </div>

          {session?.user && order.userId && (
            <ChatPanel requestType="order" requestId={order.id} currentUserId={session.user.id} initialMessages={initialMessages} hasOpenCart={false} />
          )}
        </div>

        <div className="space-y-6 max-lg:order-first">
          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{d("total")}</p>
            <p className="mt-2 font-serif text-xl text-charcoal">{formatPrice(order.total, currency)}</p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-charcoal/60">{d("paymentMethod")}</dt>
                <dd className="text-charcoal">{t.has(`paymentMethod.${order.paymentMethod}`) ? t(`paymentMethod.${order.paymentMethod}`) : order.paymentMethod}</dd>
              </div>
              {order.codDepositRequired && (
                <div className="flex justify-between gap-3">
                  <dt className="text-charcoal/60">{d("deposit")}</dt>
                  <dd className="text-charcoal">
                    {d(order.codDepositPaidAt ? "depositReceived" : "depositAwaiting", { amount: formatPrice(order.codDepositAmount!, currency) })}
                  </dd>
                </div>
              )}
              {order.paymentMethod === "COD" && (order.codAgentName || order.codAgentReference || order.codTrackingUrl) && (
                <>
                  {order.codAgentName && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-charcoal/60">{d("agent")}</dt>
                      <dd className="text-charcoal">{order.codAgentName}</dd>
                    </div>
                  )}
                  {order.codAgentReference && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-charcoal/60">{d("agentRef")}</dt>
                      <dd className="text-charcoal">{order.codAgentReference}</dd>
                    </div>
                  )}
                  {order.codTrackingUrl && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-charcoal/60">{d("tracking")}</dt>
                      <dd>
                        <a href={safeHref(order.codTrackingUrl)} target="_blank" rel="noopener noreferrer" className="text-gold-deep underline hover:text-charcoal">
                          {d("trackDelivery")}
                        </a>
                      </dd>
                    </div>
                  )}
                </>
              )}
              {order.pointsRedeemed > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-charcoal/60">{d("pointsUsed")}</dt>
                  <dd className="text-charcoal">{order.pointsRedeemed.toLocaleString(locale)} (−{formatPrice(order.pointsDiscountAmount, currency)})</dd>
                </div>
              )}
              {order.carrier && (
                <div className="flex justify-between gap-3">
                  <dt className="text-charcoal/60">{d("carrier")}</dt>
                  <dd className="text-charcoal">{order.carrier} · {order.trackingNumber}</dd>
                </div>
              )}
              {order.manualPaymentReference && (
                <div className="flex justify-between gap-3">
                  <dt className="text-charcoal/60">{d("paymentRef")}</dt>
                  <dd className="text-charcoal">{order.manualPaymentReference}</dd>
                </div>
              )}
              {order.manualReceiptUrl && (
                <div className="flex justify-between gap-3">
                  <dt className="text-charcoal/60">{d("receipt")}</dt>
                  <dd>
                    <a href={order.manualReceiptUrl} target="_blank" rel="noopener noreferrer" className="text-gold-deep underline hover:text-charcoal">
                      {d("viewFile")}
                    </a>
                  </dd>
                </div>
              )}
            </dl>
            {!isStaff && currency === "USD" && <OrderExchangeRate orderId={order.id} total={order.total} initial={order.exchangeRate} latest={latestRate} />}
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{d("customer")}</p>
            {order.user ? (
              <>
                <p className="mt-2 text-sm text-charcoal">{order.user.name ?? order.user.email}</p>
                <p className="text-xs text-charcoal/60">{order.user.email}</p>
                <p className="mt-2 text-sm text-charcoal/70">
                  {t.rich("orders.detail.rewards", { points: order.user.pointsBalance.toLocaleString(locale), b: (chunks) => <span className="font-medium text-charcoal">{chunks}</span> })}
                </p>
                {!isStaff && (
                  <Link href={`/admin/customers/${order.user.id}`} className="mt-1 inline-block text-xs text-gold underline">
                    {d("history")}
                  </Link>
                )}
              </>
            ) : (
              <>
                <p className="mt-2 text-sm text-charcoal">{walkInName}</p>
                {order.shipPhone && <p className="text-xs text-charcoal/60">{order.shipPhone}</p>}
                {order.buyerEmail && <p className="text-xs text-charcoal/60">{order.buyerEmail}</p>}
                <p className="mt-2 text-xs text-charcoal/55">{d("walkInNote")}</p>
              </>
            )}
          </div>

          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{d("actions")}</p>
            <div className="mt-3 space-y-3">
              {(order.status === "DELIVERED" || order.status === "CANCELLED") && !order.shippingToBeArranged && !order.needsPointsApproval && order.paymentMethod !== "COD" && (
                <p className="text-sm text-charcoal/60">{d(order.status === "DELIVERED" ? "nothingToDoDelivered" : "nothingToDoCancelled")}</p>
              )}
              {!isStaff && order.shippingToBeArranged && <ClearShippingToBeArrangedButton orderId={order.id} />}
              {!isStaff && order.needsPointsApproval && <ClearPointsApprovalButton orderId={order.id} />}
              {order.needsShippingDetails && <p className="text-xs text-charcoal/60">{d("awaitingShippingShort")}</p>}
              {order.status === "PENDING_PAYMENT" && order.paymentMethod === "WIRE_TRANSFER" && (!order.needsShippingDetails || !isStaff) && (
                <OrderActions orderId={order.id} orderNumber={order.orderNumber} canCancel={!isStaff} canMarkPaid={!order.needsShippingDetails} />
              )}
              {order.status === "PENDING_PAYMENT" && order.paymentMethod === "COD" && (
                <OrderActions
                  orderId={order.id}
                  orderNumber={order.orderNumber}
                  canCancel={!isStaff}
                  canMarkPaid={false}
                  cancelConfirmText={
                    order.codDepositPaidAt
                      ? d("codCancelPaid", { order: order.orderNumber })
                      : undefined
                  }
                />
              )}
              {order.paymentMethod === "COD" && order.codDepositRequired && !order.codDepositPaidAt && order.status === "PENDING_PAYMENT" && (
                <ConfirmCodDepositButton orderId={order.id} orderNumber={order.orderNumber} amount={order.codDepositAmount!} currency={currency} />
              )}
              {!order.needsShippingDetails && (
                order.status === "PAID"
                || (order.paymentMethod === "COD" && order.status === "PENDING_PAYMENT" && (!order.codDepositRequired || order.codDepositPaidAt != null))
              ) && <ShipOrderForm orderId={order.id} orderNumber={order.orderNumber} />}
              {/* Handed to the buyer in person (a walk-in sale, a collection): straight to Delivered. */}
              {order.status === "PAID" && order.paymentMethod !== "COD" && (
                <MarkHandedOverButton orderId={order.id} orderNumber={order.orderNumber} variant={order.manualSale || !order.userId ? "gold" : "outline"} />
              )}
              {isStaff && order.status === "PAID" && order.paymentMethod !== "COD" && <RevertToUnpaidForm orderId={order.id} orderNumber={order.orderNumber} />}
              {!isStaff && order.status === "SHIPPED" && order.paymentMethod !== "COD" && <MarkDeliveredButton orderId={order.id} orderNumber={order.orderNumber} />}
              {order.paymentMethod === "COD" && (order.status === "SHIPPED" || order.status === "PAID") && (
                <MarkCodCollectedButton orderId={order.id} orderNumber={order.orderNumber} />
              )}
              {order.paymentMethod === "COD" && (order.status === "SHIPPED" || order.status === "PAID" || order.status === "DELIVERED") && (
                <CodDeliveryDetailsForm
                  orderId={order.id}
                  orderNumber={order.orderNumber}
                  defaultAgentName={order.codAgentName}
                  defaultAgentReference={order.codAgentReference}
                  defaultTrackingUrl={order.codTrackingUrl}
                />
              )}
              {order.status === "PAYMENT_REVERSED" && order.paymentReversedReason && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <p className="font-medium">{d("reverted")}</p>
                  <p className="mt-1">{order.paymentReversedReason}</p>
                  {order.paymentReversedAt && <p className="mt-1 text-red-700/70">{order.paymentReversedAt.toLocaleString(locale)}</p>}
                </div>
              )}
            </div>
          </div>

          {!isStaff && order.refundRequest && (
            <RefundResolutionPanel orderId={order.id} refund={order.refundRequest} currency={order.currency === "LKR" ? "LKR" : "USD"} />
          )}
        </div>
      </div>
    </div>
  );
}
