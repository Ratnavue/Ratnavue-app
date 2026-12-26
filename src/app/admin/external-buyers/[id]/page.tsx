import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { BuyerDialog, DeleteBuyer } from "@/components/admin/external-buyers/BuyerForms";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { REQUEST_STATUS_STYLES, SUBMISSION_STATUSES, externalFormatters } from "@/lib/external-buyers-shared";
import { ContactLinks } from "@/components/admin/ContactLinks";

export default async function ExternalBuyerPage({ params }: PageProps<"/admin/external-buyers/[id]">) {
  const [{ id }, t, locale] = await Promise.all([params, getTranslations("externalBuyers"), getLocale()]);
  const f = externalFormatters(locale, t);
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
      <BackLink href="/admin/external-buyers" label={t("backToList")} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{buyer.name}</h1>
          <p className="mt-1 text-sm text-charcoal/65">{[buyer.company, buyer.country].filter(Boolean).join(" · ") || t("externalBuyer")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <BuyerDialog initial={{ id: buyer.id, name: buyer.name, company: buyer.company, country: buyer.country, phone: buyer.phone, whatsapp: buyer.whatsapp, email: buyer.email, note: buyer.note }} />
          <DeleteBuyer id={buyer.id} name={buyer.name} />
        </div>
      </div>

      <dl className="mt-4 grid gap-3 rounded-xl border border-border-subtle bg-surface p-5 text-sm sm:grid-cols-2">
        <div><dt className="text-xs uppercase tracking-wide text-charcoal/65">{t("phone")}</dt><dd className="mt-0.5 text-charcoal">{buyer.phone || buyer.whatsapp ? <ContactLinks phone={buyer.phone} whatsapp={buyer.whatsapp} /> : t("notGiven")}</dd></div>
        <div><dt className="text-xs uppercase tracking-wide text-charcoal/65">{t("email")}</dt><dd className="mt-0.5 text-charcoal [overflow-wrap:anywhere]">{buyer.email ?? t("notGiven")}</dd></div>
        {buyer.note && <div className="sm:col-span-2"><dt className="text-xs uppercase tracking-wide text-charcoal/65">{t("note")}</dt><dd className="mt-0.5 whitespace-pre-line text-charcoal">{buyer.note}</dd></div>}
      </dl>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-xl text-charcoal">{t("requests")}</h2>
        <LinkButton href={`/admin/external-buyers/${buyer.id}/new-request`} size="sm" variant="gold">{t("addRequest")}</LinkButton>
      </div>
      {buyer.requests.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-charcoal/65">{t("noRequests")}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {buyer.requests.map((r) => {
            const counts = SUBMISSION_STATUSES.map((s) => ({ s, n: r.submissions.filter((x) => x.status === s).length }))
              .filter((c) => c.n > 0)
              .map((c) => t("statusCount", { count: c.n, status: t(`submissionStatus.${c.s}`) }));
            const summary = [
              r.budget == null ? t("openBudget") : f.money(Number(r.budget), r.budgetCurrency),
              r._count.media > 0 && t("mediaCount", { count: r._count.media }),
              counts.length > 0 ? `${t("submissionCount", { count: r.submissions.length })} (${counts.join(", ")})` : t("submissionCount", { count: r.submissions.length }),
            ].filter(Boolean);
            return (
              <li key={r.id}>
                <Link href={`/admin/external-buyers/requests/${r.id}`} className="block rounded-xl border border-border-subtle bg-surface p-4 hover:border-gold/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-charcoal">{r.title ?? r.items.map((i) => i.variety).join(", ")}</span>
                    <span className="flex items-center gap-2 text-xs text-charcoal/65">
                      {t("opened", { date: f.date(r.openedOn) })}
                      <Badge className={REQUEST_STATUS_STYLES[r.status]}>{t(`requestStatus.${r.status}`)}</Badge>
                    </span>
                  </div>
                  <ul className="mt-2 text-sm text-charcoal/80">
                    {r.items.map((item) => <li key={item.id}>{f.item({ ...item, amount: Number(item.amount), pieceWeight: item.pieceWeight == null ? null : Number(item.pieceWeight) })}</li>)}
                  </ul>
                  <p className="mt-2 text-xs text-charcoal/65">{summary.join(" · ")}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
