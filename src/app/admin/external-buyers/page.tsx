import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { AdminSearchBox } from "@/components/admin/AdminSearchBox";
import { BuyerDialog } from "@/components/admin/external-buyers/BuyerForms";
import { Badge } from "@/components/ui/Badge";
import { CARD_FIRST, CARD_TABLE, CARD_TBODY, CARD_TD, CARD_THEAD, CARD_TR } from "@/components/admin/responsive-table";
import { describeItem, formatMoney } from "@/lib/external-buyers-shared";
import { ledgerDate } from "@/lib/trade-shared";

export const metadata = { title: "External Buyers" };

export default async function ExternalBuyersPage({ searchParams }: PageProps<"/admin/external-buyers">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const contains = { contains: q, mode: "insensitive" as const };
  const [buyers, openRequests] = await Promise.all([
    prisma.externalBuyer.findMany({
      where: q
        ? { OR: [{ name: contains }, { company: contains }, { country: contains }, { phone: contains }, { email: contains }, { requests: { some: { items: { some: { variety: contains } } } } }] }
        : {},
      orderBy: { name: "asc" },
      include: { requests: { select: { status: true, openedOn: true }, orderBy: { openedOn: "desc" } } },
    }),
    prisma.externalRequest.findMany({
      where: { status: "OPEN" },
      orderBy: { openedOn: "desc" },
      take: 100,
      include: {
        buyer: { select: { name: true, country: true } },
        items: { orderBy: { sortOrder: "asc" } },
        submissions: { select: { status: true } },
      },
    }),
  ]);

  return (
    <div>
      <BackLink href="/admin" label="Back to Dashboard" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">External Buyers</h1>
          <p className="mt-1 text-sm text-charcoal/65">Foreign customers who ask you to source gems: what they want, and the stones you have offered them.</p>
        </div>
        <BuyerDialog />
      </div>

      {!q && openRequests.length > 0 && (
        <section className="mt-6">
          <h2 className="font-serif text-xl text-charcoal">Open requests</h2>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {openRequests.map((r) => {
              const pending = r.submissions.filter((s) => s.status === "PENDING").length;
              const accepted = r.submissions.filter((s) => s.status === "ACCEPTED").length;
              return (
                <li key={r.id}>
                  <Link href={`/admin/external-buyers/requests/${r.id}`} className="block rounded-xl border border-border-subtle bg-surface p-4 hover:border-gold/60">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium text-charcoal">{r.buyer.name}{r.buyer.country && <span className="font-normal text-charcoal/65"> · {r.buyer.country}</span>}</span>
                      <span className="text-xs text-charcoal/65">Opened {ledgerDate(r.openedOn)}</span>
                    </div>
                    {r.title && <p className="mt-1 text-sm text-charcoal/80">{r.title}</p>}
                    <ul className="mt-2 text-sm text-charcoal/80">
                      {r.items.map((item) => <li key={item.id}>{describeItem({ ...item, amount: Number(item.amount) })}</li>)}
                    </ul>
                    <p className="mt-2 text-xs text-charcoal/65">
                      {formatMoney(r.budget == null ? null : Number(r.budget), r.budgetCurrency)} · {r.submissions.length} submission{r.submissions.length === 1 ? "" : "s"}
                      {pending > 0 && `, ${pending} pending`}{accepted > 0 && `, ${accepted} accepted`}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <h2 className="mt-8 font-serif text-xl text-charcoal">Buyers</h2>
      <div className="mt-3"><AdminSearchBox placeholder="Search by name, company, country, contact or variety..." /></div>
      <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle bg-surface">
        <table className={CARD_TABLE}>
          <thead className={CARD_THEAD}>
            <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
              <th className="px-4 py-3">Buyer</th>
              <th className="px-4 py-3">Country</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Requests</th>
              <th className="px-4 py-3">Latest</th>
            </tr>
          </thead>
          <tbody className={CARD_TBODY}>
            {buyers.map((b) => {
              const open = b.requests.filter((r) => r.status === "OPEN").length;
              return (
                <tr key={b.id} className={CARD_TR}>
                  <td className={CARD_FIRST}>
                    <Link href={`/admin/external-buyers/${b.id}`} className="text-charcoal hover:text-gold-deep">{b.name}</Link>
                    {b.company && <span className="block text-xs text-charcoal/65">{b.company}</span>}
                  </td>
                  <td data-label="Country" className={`${CARD_TD} text-charcoal/75`}>{b.country ?? "Not given"}</td>
                  <td data-label="Contact" className={`${CARD_TD} text-charcoal/75 [overflow-wrap:anywhere]`}>{[b.phone, b.email].filter(Boolean).join(" · ") || "None"}</td>
                  <td data-label="Requests" className={`${CARD_TD} text-charcoal/75`}>
                    {b.requests.length}
                    {open > 0 && <Badge className="ml-2 border-sapphire-soft/30 bg-sapphire-soft/15 text-sapphire">{open} open</Badge>}
                  </td>
                  <td data-label="Latest" className={`${CARD_TD} text-charcoal/75`}>{b.requests[0] ? ledgerDate(b.requests[0].openedOn) : "None yet"}</td>
                </tr>
              );
            })}
            {buyers.length === 0 && (
              <tr className="max-lg:block"><td colSpan={5} className="px-4 py-8 text-center text-charcoal/65 max-lg:block">{q ? "No buyers match that search." : "No buyers yet. Add one to start recording their requests."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
