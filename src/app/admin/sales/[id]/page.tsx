import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Badge } from "@/components/ui/Badge";
import { BackLink } from "@/components/admin/BackLink";
import { SaleManager } from "@/components/admin/SaleManager";
import { SALE_STATUS_STYLES, SALE_WHERE } from "@/lib/sales";
import { PAYMENT_METHOD_LABELS } from "@/lib/payments";
import { balanceDue, sumPayments } from "@/lib/payment-ledger";
import { formatPrice } from "@/lib/utils";

export const metadata = { title: "Sale" };

export default async function AdminSalePage({ params }: PageProps<"/admin/sales/[id]">) {
  const { id } = await params;
  const sale = await prisma.order.findFirst({
    where: { AND: [{ id }, SALE_WHERE] },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      items: { orderBy: { id: "asc" } },
      payments: { orderBy: { receivedAt: "asc" } },
    },
  });
  if (!sale) notFound();

  const money = (n: number) => formatPrice(n, sale.currency === "LKR" ? "LKR" : "USD");
  const paid = sumPayments(sale.payments);
  const due = balanceDue(sale.total, sale.payments);
  const adjustments = [
    ["Discount", -sale.discountAmount],
    ["Birthday discount", -sale.birthdayDiscountAmount],
    ["Bundle discount", -sale.bundleDiscountAmount],
    ["Points used", -sale.pointsDiscountAmount],
    ["Tax", sale.taxAmount],
    ["Shipping", sale.shippingAmount],
    ["Handling", sale.handlingFeeAmount],
  ].filter(([, v]) => v !== 0) as [string, number][];

  return (
    <div className="max-w-4xl">
      <BackLink href="/admin/sales" label="Back to Sales" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-mono text-2xl text-charcoal">{sale.orderNumber}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-charcoal/65">
            <Badge className={SALE_STATUS_STYLES[sale.status] ?? ""}>{sale.status.replaceAll("_", " ")}</Badge>
            <span>{sale.manualSale ? "Recorded in store" : "Online order"}</span>
            <span aria-hidden>·</span>
            <span>{sale.market === "lk" ? "Sri Lanka store" : "International store"}</span>
            <span aria-hidden>·</span>
            <span>{(sale.paidAt ?? sale.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</span>
          </p>
        </div>
        <Link href={`/admin/orders/${sale.id}`} className="text-sm text-gold-deep underline">Open full order (payments, shipping, chat)</Link>
      </div>

      <div className="mt-5">
        <SaleManager
          sale={{
            id: sale.id,
            orderNumber: sale.orderNumber,
            currency: sale.currency,
            manualSale: sale.manualSale,
            customer: sale.user ? { id: sale.user.id, name: sale.user.name, email: sale.user.email } : null,
            walkIn: { name: sale.user ? "" : sale.shipName, phone: sale.user ? "" : sale.shipPhone, email: sale.buyerEmail ?? "" },
            items: sale.items.map((i) => ({ id: i.id, label: i.label, quantity: i.quantity, unitPrice: i.unitPrice })),
          }}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="rounded-xl border border-border-subtle bg-surface p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-charcoal/65">Customer</h2>
          {sale.user ? (
            <div className="mt-2 text-sm text-charcoal">
              <p className="font-medium">{sale.user.name ?? "—"}</p>
              <p className="text-charcoal/70 [overflow-wrap:anywhere]">{sale.user.email}</p>
              {(sale.shipPhone || sale.user.phone) && <p className="text-charcoal/70">{sale.shipPhone || sale.user.phone}</p>}
              <Link href={`/admin/customers/${sale.user.id}`} className="mt-1 inline-block text-xs text-gold-deep underline">Customer profile</Link>
            </div>
          ) : (
            <div className="mt-2 text-sm text-charcoal">
              <p className="font-medium">{sale.shipName.trim() || "Name not given"} <span className="text-xs font-normal text-charcoal/55">walk-in</span></p>
              {sale.shipPhone && <p className="text-charcoal/70">{sale.shipPhone}</p>}
              {sale.buyerEmail && <p className="text-charcoal/70 [overflow-wrap:anywhere]">{sale.buyerEmail}</p>}
            </div>
          )}
          {!sale.manualSale && !sale.needsShippingDetails && (
            <p className="mt-3 text-xs text-charcoal/60">Ships to {[sale.shipAddressLine1, sale.shipCity, sale.shipCountry].filter(Boolean).join(", ")}</p>
          )}
        </section>

        <section className="rounded-xl border border-border-subtle bg-surface p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-charcoal/65">Payments</h2>
          {sale.payments.length === 0 ? (
            <p className="mt-2 text-sm text-charcoal/60">No payments recorded.</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-sm">
              {sale.payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-3">
                  <span className="min-w-0 text-charcoal/70 [overflow-wrap:anywhere]">
                    {p.receivedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · {PAYMENT_METHOD_LABELS[p.method] ?? p.method}
                    {p.reference && <span className="text-charcoal/55"> · {p.reference}</span>}
                  </span>
                  <span className="whitespace-nowrap text-charcoal">{money(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex justify-between border-t border-border-subtle pt-2 text-sm">
            <span className="text-charcoal/70">Paid</span>
            <span className="text-charcoal">{money(paid)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-charcoal/70">Balance</span>
            <span className={due > 0 ? "text-amber-800" : "text-charcoal/60"}>{due > 0 ? `${money(due)} due` : "Nothing due"}</span>
          </div>
        </section>
      </div>

      <section className="mt-4 rounded-xl border border-border-subtle bg-surface p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-charcoal/65">Items</h2>
        <ul className="mt-2 divide-y divide-border-subtle text-sm">
          {sale.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3 py-2">
              <span className="text-charcoal">
                {i.label}
                {i.quantity > 1 && <span className="text-charcoal/60"> × {i.quantity} at {money(i.unitPrice)}</span>}
              </span>
              <span className="whitespace-nowrap text-charcoal">{money(i.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 space-y-1 border-t border-border-subtle pt-2 text-sm">
          {adjustments.length > 0 && (
            <div className="flex justify-between text-charcoal/70"><span>Items</span><span>{money(sale.subtotal)}</span></div>
          )}
          {adjustments.map(([label, value]) => (
            <div key={label} className="flex justify-between text-charcoal/70"><span>{label}</span><span>{value < 0 ? `−${money(-value)}` : money(value)}</span></div>
          ))}
          <div className="flex justify-between font-medium text-charcoal"><span>Total</span><span>{money(sale.total)}</span></div>
        </div>
      </section>
    </div>
  );
}
