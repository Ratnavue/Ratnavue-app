import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { BackLink } from "@/components/admin/BackLink";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { CARD_TABLE, CARD_THEAD, CARD_TBODY, CARD_TR, CARD_TD, CARD_FIRST, CARD_SECOND, CARD_TD_ACTIONS } from "@/components/admin/responsive-table";
import { SALE_STATUS_STYLES, SALE_WHERE } from "@/lib/sales";
import { balanceDue } from "@/lib/payment-ledger";
import { cn, formatPrice } from "@/lib/utils";

export const metadata = { title: "Sales" };

const PAGE_SIZE = 25;

function money(amount: number, currency: string) {
  return formatPrice(amount, currency === "LKR" ? "LKR" : "USD");
}

export default async function AdminSalesPage({ searchParams }: PageProps<"/admin/sales">) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const market = sp.market === "lk" || sp.market === "intl" ? sp.market : undefined;
  const source = sp.source === "store" || sp.source === "online" ? sp.source : undefined;

  const contains = { contains: q, mode: "insensitive" as const };
  const where: Prisma.OrderWhereInput = {
    AND: [
      SALE_WHERE,
      market ? { market } : {},
      source ? { manualSale: source === "store" } : {},
      q
        ? { OR: [{ orderNumber: contains }, { shipName: contains }, { shipPhone: contains }, { buyerEmail: contains }, { user: { email: contains } }, { user: { name: contains } }, { items: { some: { label: contains } } }] }
        : {},
    ],
  };

  const [sales, total, sums] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { user: { select: { name: true, email: true } }, items: { select: { label: true } }, payments: { select: { amount: true } } },
    }),
    prisma.order.count({ where }),
    prisma.order.groupBy({ by: ["currency"], where, _sum: { total: true }, _count: true }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const filterHref = (over: Record<string, string | undefined>) => {
    const params = { ...(q ? { q } : {}), ...(market ? { market } : {}), ...(source ? { source } : {}), ...over };
    return `/admin/sales?${new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => e[1] != null)).toString()}`;
  };
  const chip = (active: boolean) => cn("rounded-full border px-3 py-1 text-xs", active ? "border-gold-deep bg-gold/20 text-charcoal" : "border-border-subtle text-charcoal/70");

  return (
    <div>
      <BackLink href="/admin" label="Back to Dashboard" />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">Sales</h1>
          <p className="mt-1 text-sm text-charcoal/60">Every sale, online and in store. Open one to see it in full, edit it or delete it. Editing and deleting ask for your password.</p>
        </div>
        <Link href="/admin/orders/manual/new" className="shrink-0">
          <Button type="button" variant="outline" size="sm">Record a sale</Button>
        </Link>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {sums.length === 0 && (
          <div className="rounded-xl border border-border-subtle bg-surface p-4">
            <p className="text-xs uppercase tracking-wide text-charcoal/60">Sales</p>
            <p className="mt-1 font-serif text-2xl text-charcoal">0</p>
          </div>
        )}
        {sums.map((s) => (
          <div key={s.currency} className="rounded-xl border border-border-subtle bg-surface p-4">
            <p className="text-xs uppercase tracking-wide text-charcoal/60">{s.currency === "LKR" ? "Sri Lanka store" : "International store"}</p>
            <p className="mt-1 font-serif text-2xl text-charcoal">{money(s._sum.total ?? 0, s.currency)}</p>
            <p className="text-[11px] text-charcoal/60">{s._count} sale{s._count === 1 ? "" : "s"}{q || market || source ? " matching these filters" : ""}</p>
          </div>
        ))}
      </div>

      <div className="mt-6">
        <AdminSearchBox placeholder="Search by sale number, customer, phone or item..." />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={filterHref({ market: undefined })} className={chip(!market)}>All stores</Link>
        <Link href={filterHref({ market: "intl" })} className={chip(market === "intl")}>International</Link>
        <Link href={filterHref({ market: "lk" })} className={chip(market === "lk")}>Sri Lanka</Link>
        <span className="mx-1 w-px bg-border-subtle" aria-hidden />
        <Link href={filterHref({ source: undefined })} className={chip(!source)}>Online &amp; in store</Link>
        <Link href={filterHref({ source: "online" })} className={chip(source === "online")}>Online</Link>
        <Link href={filterHref({ source: "store" })} className={chip(source === "store")}>Recorded in store</Link>
      </div>

      <div className="mt-6 relative overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">Sale #</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Items</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Balance</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {sales.map((s) => {
              const due = balanceDue(s.total, s.payments);
              const customer = s.user ? s.user.name || s.user.email : s.shipName.trim() || "Walk-in";
              return (
                <tr key={s.id} className={CARD_TR}>
                  <td className={`${CARD_FIRST} font-mono text-charcoal`}>
                    <Link href={`/admin/sales/${s.id}`} className="whitespace-nowrap hover:text-gold-deep hover:underline">{s.orderNumber}</Link>
                    <span className="ml-2 font-sans text-[10px] uppercase tracking-wide text-charcoal/55">{s.manualSale ? "In store" : "Online"} · {s.market === "lk" ? "LK" : "Intl"}</span>
                  </td>
                  <td data-label="Date" className={`${CARD_TD} whitespace-nowrap text-charcoal/70`}>{(s.paidAt ?? s.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</td>
                  <td data-label="Customer" className={`${CARD_TD} text-charcoal`}>
                    {customer}
                    {!s.user && <span className="ml-1.5 text-[11px] text-charcoal/55">walk-in</span>}
                  </td>
                  <td data-label="Items" className={`${CARD_TD} max-w-xs text-charcoal/70`}>
                    <span className="line-clamp-2">{s.items.map((i) => i.label).join(", ")}</span>
                  </td>
                  <td data-label="Total" className={`${CARD_TD} whitespace-nowrap text-charcoal`}>{money(s.total, s.currency)}</td>
                  <td data-label="Balance" className={`${CARD_TD} whitespace-nowrap`}>
                    {due > 0 ? <span className="text-amber-800">{money(due, s.currency)} due</span> : <span className="text-charcoal/55">Paid</span>}
                  </td>
                  <td data-label="Status" className={CARD_SECOND}><Badge className={SALE_STATUS_STYLES[s.status] ?? ""}>{s.status.replaceAll("_", " ")}</Badge></td>
                  <td className={CARD_TD_ACTIONS}>
                    <Link href={`/admin/sales/${s.id}`} className="text-xs text-gold-deep underline">View</Link>
                  </td>
                </tr>
              );
            })}
            {sales.length === 0 && (
              <tr className="max-lg:block"><td colSpan={8} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">No sales found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination currentPage={page} totalPages={totalPages} searchParams={sp} />
    </div>
  );
}
