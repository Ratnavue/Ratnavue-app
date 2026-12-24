import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { BuyerDialog, DeleteBuyer } from "@/components/admin/external-buyers/BuyerForms";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { REQUEST_STATUS_LABELS, REQUEST_STATUS_STYLES, describeItem, formatMoney } from "@/lib/external-buyers-shared";
import { ledgerDate } from "@/lib/trade-shared";

export default async function ExternalBuyerPage({ params }: PageProps<"/admin/external-buyers/[id]">) {
  const { id } = await params;
  const buyer = await prisma.externalBuyer.findUnique({
    where: { id },
    include: {
      requests: {
        orderBy: { openedOn: "desc" },
        include: { items: { orderBy: { sortOrder: "asc" } }, submissions: { select: { status: true } }, _count: { select: { media: true } } },
      },
    },
  });
  if (!buyer) notFound();

  return (
    <div>
      <BackLink href="/admin/external-buyers" label="Back to External Buyers" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{buyer.name}</h1>
          <p className="mt-1 text-sm text-charcoal/65">{[buyer.company, buyer.country].filter(Boolean).join(" · ") || "External buyer"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <BuyerDialog initial={{ id: buyer.id, name: buyer.name, company: buyer.company, country: buyer.country, phone: buyer.phone, email: buyer.email, note: buyer.note }} />
          <DeleteBuyer id={buyer.id} name={buyer.name} />
        </div>
      </div>

      <dl className="mt-4 grid gap-3 rounded-xl border border-border-subtle bg-surface p-5 text-sm sm:grid-cols-2">
        <div><dt className="text-xs uppercase tracking-wide text-charcoal/65">Phone or WhatsApp</dt><dd className="mt-0.5 text-charcoal">{buyer.phone ?? "Not given"}</dd></div>
        <div><dt className="text-xs uppercase tracking-wide text-charcoal/65">Email</dt><dd className="mt-0.5 text-charcoal [overflow-wrap:anywhere]">{buyer.email ?? "Not given"}</dd></div>
        {buyer.note && <div className="sm:col-span-2"><dt className="text-xs uppercase tracking-wide text-charcoal/65">Note</dt><dd className="mt-0.5 whitespace-pre-line text-charcoal">{buyer.note}</dd></div>}
      </dl>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-xl text-charcoal">Requests</h2>
        <LinkButton href={`/admin/external-buyers/${buyer.id}/new-request`} size="sm" variant="gold">Add a request</LinkButton>
      </div>
      {buyer.requests.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-charcoal/65">No requests yet.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {buyer.requests.map((r) => {
            const counts = Object.entries(
              r.submissions.reduce<Record<string, number>>((acc, s) => ({ ...acc, [s.status]: (acc[s.status] ?? 0) + 1 }), {}),
            ).map(([status, n]) => `${n} ${status.toLowerCase().replace("_", " ")}`);
            return (
              <li key={r.id}>
                <Link href={`/admin/external-buyers/requests/${r.id}`} className="block rounded-xl border border-border-subtle bg-surface p-4 hover:border-gold/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-charcoal">{r.title ?? r.items.map((i) => i.variety).join(", ")}</span>
                    <span className="flex items-center gap-2 text-xs text-charcoal/65">
                      Opened {ledgerDate(r.openedOn)}
                      <Badge className={REQUEST_STATUS_STYLES[r.status]}>{REQUEST_STATUS_LABELS[r.status]}</Badge>
                    </span>
                  </div>
                  <ul className="mt-2 text-sm text-charcoal/80">
                    {r.items.map((item) => <li key={item.id}>{describeItem({ ...item, amount: Number(item.amount) })}</li>)}
                  </ul>
                  <p className="mt-2 text-xs text-charcoal/65">
                    {formatMoney(r.budget == null ? null : Number(r.budget), r.budgetCurrency)}
                    {r._count.media > 0 && ` · ${r._count.media} photo${r._count.media === 1 ? "" : "s"} or video${r._count.media === 1 ? "" : "s"}`}
                    {` · ${r.submissions.length} submission${r.submissions.length === 1 ? "" : "s"}`}
                    {counts.length > 0 && ` (${counts.join(", ")})`}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
