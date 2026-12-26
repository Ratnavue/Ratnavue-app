"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ExternalLink, PanelRight, Truck } from "lucide-react";
import { orderPeekAction, type OrderPeek } from "@/actions/order-panel";
import { markOrderShippedByAdmin } from "@/actions/orders";
import { SideDrawer, DrawerSkeleton, useDrawerRow, openDrawer } from "@/components/admin/SideDrawer";
import { MarkHandedOverButton } from "@/components/admin/MarkHandedOverButton";
import { MarkDeliveredButton } from "@/components/admin/MarkDeliveredButton";
import { ContactLinks } from "@/components/admin/ContactLinks";
import { useAdminAction } from "@/lib/hooks/useAdminAction";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Label, FieldError } from "@/components/ui/Field";
import { ORDER_STATUS_STYLES } from "@/components/admin/order-status";
import { formatPrice } from "@/lib/utils";

const PANEL_EVENT = "admin-order-panel";

/** The button on an orders-list row that opens its side panel. */
export function OrderPanelButton({ id, orderNumber }: { id: string; orderNumber: string }) {
  const t = useTranslations("admin.orderPanel");
  return (
    <button
      type="button"
      onClick={() => openDrawer(PANEL_EVENT, id)}
      title={t("open")}
      aria-label={t("openNamed", { order: orderNumber })}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-charcoal/45 transition-colors hover:bg-gold/15 hover:text-charcoal"
    >
      <PanelRight className="h-4 w-4" aria-hidden />
    </button>
  );
}

type Loaded = { id: string; order: OrderPeek | null; failed?: boolean };

/**
 * An order at a glance beside the orders list: who, what, the money, where
 * it goes, and the next step (ship it, hand it over, confirm delivery)
 * right here. ← and → move through the orders on the page; Esc closes.
 */
export function OrderPanelDrawer({ ids }: { ids: string[] }) {
  const t = useTranslations("admin.orderPanel");
  const tp = useTranslations("admin.peek");
  const { openId, close, step } = useDrawerRow(PANEL_EVENT, ids);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!openId) return;
    let live = true;
    orderPeekAction(openId)
      .then((order) => live && setLoaded({ id: openId, order }))
      .catch(() => live && setLoaded({ id: openId, order: null, failed: true }));
    return () => {
      live = false;
    };
  }, [openId, reload]);

  if (!openId) return null;
  const current = loaded?.id === openId ? loaded : null;
  const order = current?.order ?? null;

  return (
    <SideDrawer
      title={order?.orderNumber ?? t("title")}
      subtitle={order ? order.customer.name || order.customer.email || t("walkIn") : undefined}
      onClose={close}
      step={step}
      footer={
        order && (
          <Link href={`/admin/orders/${order.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-night px-4 py-2 text-sm text-cream hover:bg-charcoal">
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            {t("openFull")}
          </Link>
        )
      }
    >
      {!current ? (
        <DrawerSkeleton />
      ) : !order ? (
        <p className="p-6 text-sm text-charcoal/65">{current.failed ? tp("failed") : t("missing")}</p>
      ) : (
        <OrderBody key={order.id} order={order} onChanged={() => setReload((n) => n + 1)} />
      )}
    </SideDrawer>
  );
}

function OrderBody({ order, onChanged }: { order: OrderPeek; onChanged: () => void }) {
  const t = useTranslations("admin.orderPanel");
  const ta = useTranslations("admin");
  const locale = useLocale();
  const currency = order.currency === "LKR" ? "LKR" : "USD";
  const money = (n: number) => `${formatPrice(n, currency)}${currency === "USD" && order.currency !== "USD" ? ` ${order.currency}` : ""}`;
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : null);
  const statusLabel = ta.has(`orderStatus.${order.status}`) ? ta(`orderStatus.${order.status}` as "orderStatus.PAID") : order.status;
  const method = ta.has(`paymentMethod.${order.paymentMethod}`) ? ta(`paymentMethod.${order.paymentMethod}` as "paymentMethod.CASH") : order.paymentMethod;

  const timeline = [
    { key: "placed", at: order.createdAt },
    { key: "paid", at: order.paidAt },
    { key: "shipped", at: order.shippedAt },
    { key: "delivered", at: order.deliveredAt },
  ];

  return (
    <div className="space-y-5 p-4">
      {/* Where it stands */}
      <div className="flex flex-wrap items-center gap-2">
        <Badge className={ORDER_STATUS_STYLES[order.status] ?? ""}>{statusLabel}</Badge>
        <span className="text-xs text-charcoal/60">{method}</span>
        <span className="text-xs text-charcoal/40">·</span>
        <span className="text-xs text-charcoal/60">{order.market === "lk" ? ta("store.lk") : ta("store.intl")}</span>
        {order.flags.manualSale && <Badge className="border-sapphire-soft/30 bg-sapphire-soft/15 text-sapphire">{ta("orders.badge.manualSale")}</Badge>}
        {order.flags.fromQuote && <Badge className="border-border-subtle text-charcoal/60">{ta("orders.badge.quote")}</Badge>}
        {order.flags.fromSourcing && <Badge className="border-border-subtle text-charcoal/60">{ta("orders.badge.sourcing")}</Badge>}
        {order.flags.shippingToBeArranged && <Badge className="border-amber-300 bg-amber-50 text-amber-800">{ta("orders.badge.shippingTbd")}</Badge>}
        {order.flags.needsPointsApproval && <Badge className="border-amber-300 bg-amber-50 text-amber-800">{ta("orders.badge.needsPoints")}</Badge>}
      </div>

      <ol className="grid grid-cols-4 gap-1 text-center text-[11px]">
        {timeline.map((s) => (
          <li key={s.key} className={s.at ? "text-charcoal" : "text-charcoal/35"}>
            <span className={`mx-auto mb-1 block h-1.5 rounded-full ${s.at ? "bg-gold" : "bg-charcoal/10"}`} />
            <span className="block font-medium">{t(`steps.${s.key}` as "steps.placed")}</span>
            <span className="block text-charcoal/55">{when(s.at) ?? "—"}</span>
          </li>
        ))}
      </ol>

      {/* Next step */}
      <NextStep order={order} onChanged={onChanged} />

      {/* Who */}
      <section>
        <h3 className="text-xs font-medium uppercase tracking-wide text-charcoal/55">{t("customer")}</h3>
        <p className="mt-1 text-sm text-charcoal">{order.customer.name || t("nameNotGiven")}</p>
        {!order.customer.registered && <p className="text-xs text-charcoal/55">{t("walkIn")}</p>}
        <ContactLinks phone={order.customer.phone || null} email={order.customer.email} className="mt-1 text-xs" />
      </section>

      <section>
        <h3 className="text-xs font-medium uppercase tracking-wide text-charcoal/55">{t("shipTo")}</h3>
        {order.address ? (
          <address className="mt-1 text-sm not-italic leading-relaxed text-charcoal">
            {order.address.map((line) => (
              <span key={line} className="block">{line}</span>
            ))}
          </address>
        ) : (
          <p className="mt-1 text-sm text-charcoal/55">{t("noAddress")}</p>
        )}
      </section>

      {/* What */}
      <section>
        <h3 className="text-xs font-medium uppercase tracking-wide text-charcoal/55">{t("items")}</h3>
        <ul className="mt-1.5 divide-y divide-border-subtle rounded-xl border border-border-subtle">
          {order.lines.map((line, i) => (
            <li key={i} className="flex items-center gap-3 p-2.5">
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-ivory-soft">
                {line.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={line.image} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                {line.href ? (
                  <Link href={line.href} className="block truncate text-sm text-charcoal hover:text-gold-deep">{line.label}</Link>
                ) : (
                  <p className="truncate text-sm text-charcoal">{line.label}</p>
                )}
                <p className="text-xs text-charcoal/55">
                  {line.itemNumber && <span className="font-mono">{line.itemNumber} · </span>}
                  {money(line.unitPrice)} × {line.quantity}
                </p>
              </div>
              <p className="text-sm tabular-nums text-charcoal">{money(line.lineTotal)}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Money */}
      <dl className="space-y-1 text-sm">
        {order.money.map((m) => (
          <div key={m.key} className="flex justify-between text-charcoal/70">
            <dt>{t(`money.${m.key}` as "money.subtotal")}</dt>
            <dd className="tabular-nums">{money(m.amount)}</dd>
          </div>
        ))}
        <div className="flex justify-between border-t border-border-subtle pt-1.5 font-medium text-charcoal">
          <dt>{t("money.total")}</dt>
          <dd className="font-serif text-lg tabular-nums">{money(order.total)}</dd>
        </div>
      </dl>
    </div>
  );
}

/** What can be done next with the order, without opening its page. */
function NextStep({ order, onChanged }: { order: OrderPeek; onChanged: () => void }) {
  const t = useTranslations("admin.orderPanel");
  const shipped = order.shipping.trackingNumber;
  const canHandOver = order.status === "PAID" && order.paymentMethod !== "COD";
  if (!order.canShip && !canHandOver && !order.canDeliver && !shipped) return null;

  return (
    <section className="rounded-xl border border-gold/40 bg-gold/5 p-3">
      {shipped && (
        <p className="flex items-center gap-2 text-sm text-charcoal">
          <Truck className="h-4 w-4 text-charcoal/55" aria-hidden />
          <span>{order.shipping.carrier}</span>
          {order.shipping.trackingUrl ? (
            <a href={order.shipping.trackingUrl} target="_blank" rel="noopener noreferrer" className="font-mono text-xs underline decoration-charcoal/30 underline-offset-2 hover:text-gold-deep">{shipped}</a>
          ) : (
            <span className="font-mono text-xs">{shipped}</span>
          )}
        </p>
      )}
      {order.canShip && <ShipInline order={order} onShipped={onChanged} />}
      {canHandOver && (
        <div className={order.canShip ? "mt-3 border-t border-gold/30 pt-3" : ""}>
          <p className="mb-1.5 text-xs text-charcoal/60">{t("handOverHint")}</p>
          <MarkHandedOverButton orderId={order.id} orderNumber={order.orderNumber} onDone={onChanged} variant={order.flags.manualSale || !order.customer.registered ? "gold" : "outline"} />
        </div>
      )}
      {order.canDeliver && (
        <div className={shipped ? "mt-2" : ""}>
          <MarkDeliveredButton orderId={order.id} orderNumber={order.orderNumber} onDone={onChanged} />
        </div>
      )}
    </section>
  );
}

function ShipInline({ order, onShipped }: { order: OrderPeek; onShipped: () => void }) {
  const t = useTranslations("admin.orders.ship");
  const common = useTranslations("admin.common");
  const router = useRouter();
  const { pending, error, run } = useAdminAction();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    run(
      () => markOrderShippedByAdmin(order.id, data),
      () => {
        router.refresh();
        onShipped();
      },
    );
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label htmlFor={`carrier-${order.id}`}>{t("carrier")}</Label>
          <Input id={`carrier-${order.id}`} name="carrier" required placeholder={t("carrierPlaceholder")} />
        </div>
        <div>
          <Label htmlFor={`tracking-${order.id}`}>{t("tracking")}</Label>
          <Input id={`tracking-${order.id}`} name="trackingNumber" required />
        </div>
      </div>
      <div>
        <Label htmlFor={`url-${order.id}`}>{t("trackingUrl")}</Label>
        <Input id={`url-${order.id}`} name="trackingUrl" type="url" placeholder="https://..." />
      </div>
      <FieldError>{error ?? undefined}</FieldError>
      <Button type="submit" size="sm" variant="gold" disabled={pending}>{pending ? common("saving") : t("submit")}</Button>
    </form>
  );
}
