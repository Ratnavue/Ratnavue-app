import { notFound } from "next/navigation";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { QuoteStatusBadge, Badge } from "@/components/ui/Badge";
import { BackLink } from "@/components/admin/BackLink";
import { DisableUserControl } from "@/components/admin/DisableUserControl";
import { AuthenticatorResetControl } from "@/components/admin/AuthenticatorResetControl";
import { describeDisabledWith } from "@/lib/user-status";
import { formatPrice } from "@/lib/utils";
import { ledgerDate, ledgerMoney, saleCode } from "@/lib/trade-shared";

const ORDER_STATUS_STYLES: Record<string, string> = {
  PENDING_PAYMENT: "bg-amber-50 text-amber-800 border-amber-200",
  PAID: "bg-emerald-50 text-emerald-800 border-emerald-200",
  SHIPPED: "bg-sapphire-soft/15 text-sapphire border-sapphire-soft/30",
  DELIVERED: "bg-gold-soft/25 text-charcoal border-gold/40",
  PAYMENT_FAILED: "bg-red-50 text-red-700 border-red-200",
  CANCELLED: "bg-charcoal/5 text-charcoal/60 border-charcoal/15",
};

export default async function AdminCustomerDetailPage({ params }: PageProps<"/admin/customers/[id]">) {
  const { id } = await params;
  const customer = await prisma.user.findUnique({
    where: { id },
    include: {
      quoteRequests: { orderBy: { createdAt: "desc" }, include: { gemstone: true, jewelry: true } },
      sourcingRequest: { orderBy: { createdAt: "desc" } },
      manualCustomers: { select: { id: true, name: true, sales: { orderBy: { soldAt: "desc" }, select: { id: true, number: true, description: true, soldAt: true, amount: true, currency: true } } } },
      pointsTransactions: { orderBy: { createdAt: "desc" }, take: 10 },
      orders: {
        orderBy: { createdAt: "desc" },
        select: { id: true, orderNumber: true, status: true, total: true, currency: true, pointsRedeemed: true, pointsDiscountAmount: true, createdAt: true },
      },
    },
  });

  if (!customer) notFound();
  const [t, tc, tType, tPeople, tOrder, locale] = await Promise.all([
    getTranslations("admin.people.customer"),
    getTranslations("admin.people.customers"),
    getTranslations("admin.people.customerType"),
    getTranslations("admin.people"),
    getTranslations("admin.orderStatus"),
    getLocale(),
  ]);
  const disabledLabel = describeDisabledWith(customer, { until: (date) => tPeople("disabled.until", { date: date.toLocaleDateString(locale) }), permanent: tPeople("disabled.permanent") });

  return (
    <div>
      <BackLink href="/admin/customers" label={tc("back")} />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-serif text-3xl text-charcoal">{customer.name}</h1>
        <Badge className={customer.customerType === "WHOLESALE" ? "border-gold/40 bg-gold/15 text-charcoal" : "border-border-subtle bg-charcoal/5 text-charcoal/70"}>
          {tType(customer.customerType === "WHOLESALE" ? "WHOLESALE" : "RETAIL")}
        </Badge>
      </div>
      {customer.role !== "ADMIN" && (
        <div className="mt-2">
          <DisableUserControl userId={customer.id} name={customer.name ?? customer.email} status={disabledLabel ? { label: disabledLabel, reason: customer.disabledReason } : null} />
        </div>
      )}
      {/* An admin's own is turned off from their security page; another admin's can be here. */}
      {customer.totpEnabledAt && (
        <div className="mt-2">
          <AuthenticatorResetControl userId={customer.id} name={customer.name ?? customer.email} enabled />
        </div>
      )}
      <p className="mt-2 text-sm text-charcoal/60">{customer.email}{customer.phone ? ` · ${customer.phone}` : ""}</p>
      <p className="mt-1 text-xs text-charcoal/45">{t("joined", { date: customer.createdAt.toLocaleDateString(locale) })}</p>
      {customer.customerType === "WHOLESALE" && (
        <p className="mt-1 text-xs text-charcoal/60">
          {customer.businessName ?? "—"}{customer.businessRegNo ? ` · ${t("reg", { number: customer.businessRegNo })}` : ""}
          {customer.wholesaleStatus && ` · ${tPeople(`wholesaleStatus.${customer.wholesaleStatus}`)}`}
        </p>
      )}

      <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <p className="text-xs uppercase tracking-wide text-charcoal/65">{t("points")}</p>
        <p className="mt-1 font-serif text-2xl text-charcoal">{customer.pointsBalance.toLocaleString(locale)}</p>
        {customer.pointsTransactions.length > 0 && (
          <div className="mt-3 space-y-1.5 border-t border-border-subtle pt-3">
            {customer.pointsTransactions.map((tx) => (
              <div key={tx.id} className="flex justify-between text-sm">
                <span className="text-charcoal/70">{tPeople.has(`pointsReason.${tx.reason}`) ? tPeople(`pointsReason.${tx.reason}`) : tx.reason.replaceAll("_", " ")}</span>
                <span className={tx.amount >= 0 ? "text-emerald-700" : "text-charcoal/70"}>{tx.amount >= 0 ? "+" : ""}{tx.amount}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-8">
        <p className="font-serif text-xl text-charcoal">{t("orders")}</p>
        <div className="mt-3 space-y-2">
          {customer.orders.map((o) => (
            <Link
              key={o.id}
              href={`/admin/orders/${o.id}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface px-4 py-3 hover:border-gold"
            >
              <div>
                <span className="font-mono text-sm text-charcoal">{o.orderNumber}</span>
                <span className="ml-2 text-xs text-charcoal/50">{o.createdAt.toLocaleDateString(locale)}</span>
              </div>
              <div className="flex items-center gap-3">
                {o.pointsRedeemed > 0 && (
                  <span className="text-xs text-charcoal/60">{t("pointsUsed", { count: o.pointsRedeemed })}</span>
                )}
                <span className="text-sm text-charcoal">{formatPrice(o.total, o.currency === "LKR" ? "LKR" : "USD")}</span>
                <Badge className={ORDER_STATUS_STYLES[o.status] ?? ""}>{tOrder.has(o.status) ? tOrder(o.status) : o.status.replaceAll("_", " ")}</Badge>
              </div>
            </Link>
          ))}
          {customer.orders.length === 0 && <p className="text-sm text-charcoal/50">{t("noOrders")}</p>}
        </div>
      </div>

      {customer.manualCustomers.map((m) => (
        <div key={m.id} className="mt-8">
          <p className="font-serif text-xl text-charcoal">{t("privateSales")}</p>
          <p className="mt-1 text-xs text-charcoal/60">
            {t.rich("mergedWith", { name: m.name, link: (chunks) => <Link href={`/admin/customers/manual/${m.id}`} className="text-gold-deep underline">{chunks}</Link> })}
          </p>
          <div className="mt-3 space-y-2">
            {m.sales.map((s) => (
              <Link key={s.id} href={`/admin/ledger/${s.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface px-4 py-3 text-sm text-charcoal hover:border-gold">
                <span>{saleCode(s.number)} · {s.description} <span className="text-xs text-charcoal/60">{ledgerDate(s.soldAt)}</span></span>
                <span>{ledgerMoney(s.amount, s.currency)}</span>
              </Link>
            ))}
            {m.sales.length === 0 && <p className="text-sm text-charcoal/60">{t("noPrivateSales")}</p>}
          </div>
        </div>
      ))}

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <div>
          <p className="font-serif text-xl text-charcoal">{t("quotes")}</p>
          <div className="mt-3 space-y-2">
            {customer.quoteRequests.map((q) => (
              <Link key={q.id} href={`/admin/quotes/${q.id}`} className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface px-4 py-3 hover:border-gold">
                <span className="text-sm text-charcoal">{q.gemstone?.name ?? q.jewelry?.name ?? t("configuredGem")}</span>
                <QuoteStatusBadge status={q.status} />
              </Link>
            ))}
            {customer.quoteRequests.length === 0 && <p className="text-sm text-charcoal/50">{t("noQuotes")}</p>}
          </div>
        </div>

        <div>
          <p className="font-serif text-xl text-charcoal">{t("sourcing")}</p>
          <div className="mt-3 space-y-2">
            {customer.sourcingRequest.map((r) => (
              <Link key={r.id} href={`/admin/sourcing/${r.id}`} className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface px-4 py-3 hover:border-gold">
                <span className="text-sm text-charcoal">{r.mineralDescription}</span>
                <QuoteStatusBadge status={r.status} />
              </Link>
            ))}
            {customer.sourcingRequest.length === 0 && <p className="text-sm text-charcoal/50">{t("noSourcing")}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
