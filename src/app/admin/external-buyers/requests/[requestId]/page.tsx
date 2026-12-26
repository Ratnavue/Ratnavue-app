import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { BackLink } from "@/components/admin/BackLink";
import { ExternalMediaGallery } from "@/components/admin/external-buyers/ExternalMedia";
import { AdminCommentThread, BuyerResponseBadge, type AdminComment } from "@/components/admin/external-buyers/Feedback";
import {
  DeleteRequest,
  DeleteSubmission,
  RequestStatusPicker,
  SubmissionDialog,
  SubmissionStatusPicker,
} from "@/components/admin/external-buyers/SubmissionForms";
import { ShareLinks } from "@/components/admin/external-buyers/ShareLinks";
import { SupplierMatches, type MatchTab } from "@/components/admin/external-buyers/SupplierMatches";
import { enquiryText, matchSuppliers, whatsappNumber } from "@/lib/supplier-match";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { SUBMISSION_STATUSES, SUBMISSION_STATUS_STYLES, externalFormatters } from "@/lib/external-buyers-shared";
import { toDateInput, todayInColombo } from "@/lib/trade-shared";
import { SHARE_LOCK_AFTER, shareState } from "@/lib/external-share";
import { SITE_URL } from "@/lib/seo";

export default async function ExternalRequestPage({ params }: PageProps<"/admin/external-buyers/requests/[requestId]">) {
  const [{ requestId }, t, locale, session] = await Promise.all([params, getTranslations("externalBuyers"), getLocale(), auth()]);
  // Staff pick suppliers here too, but the suppliers pages are admin-only.
  const isAdmin = session?.user?.role === "ADMIN";
  const f = externalFormatters(locale, t);
  const request = await prisma.externalRequest.findUnique({
    where: { id: requestId },
    include: {
      buyer: { select: { id: true, name: true, country: true } },
      items: { orderBy: { sortOrder: "asc" } },
      media: { orderBy: { sortOrder: "asc" } },
      submissions: { orderBy: [{ submittedOn: "desc" }, { createdAt: "desc" }], include: { media: { orderBy: { sortOrder: "asc" } }, supplier: { select: { id: true, name: true, role: true } } } },
      comments: { orderBy: { createdAt: "asc" } },
      shares: { orderBy: { createdAt: "desc" }, include: { visits: { orderBy: { at: "desc" }, take: 25 }, _count: { select: { visits: true } } } },
    },
  });
  if (!request) notFound();
  // Everything the supplier finder weighs: tags, the stock they sold you and their offers on buyer requests.
  const supplierRows = await prisma.supplier.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, role: true, specialties: true, phone: true, whatsapp: true, email: true,
      lots: { select: { name: true, acquiredAt: true, stockItems: { select: { name: true } } } },
      externalSubmissions: { select: { requestId: true, status: true, buyerResponse: true, createdAt: true, description: true, request: { select: { items: { select: { variety: true } } } } } },
    },
  });
  const suppliers = supplierRows.map((s) => ({ id: s.id, name: s.name, role: s.role, specialties: s.specialties }));
  const matchInput = supplierRows.map((s) => ({
    id: s.id,
    name: s.name,
    specialties: s.specialties,
    lots: s.lots.map((l) => ({ names: [l.name, ...l.stockItems.map((x) => x.name)], acquiredAt: l.acquiredAt })),
    offers: s.externalSubmissions.map((o) => ({
      requestId: o.requestId,
      varieties: [...o.request.items.map((x) => x.variety), ...(o.description ? [o.description] : [])],
      status: o.status,
      buyerResponse: o.buyerResponse,
      at: o.createdAt,
    })),
  }));
  const contactOf = new Map(supplierRows.map((s) => [s.id, { whatsapp: whatsappNumber(s.whatsapp || s.phone), email: s.email }]));
  const matchTabs: MatchTab[] = request.items.map((item) => {
    const wanted = { variety: item.variety, amount: Number(item.amount), unit: item.unit, pieceWeight: item.pieceWeight == null ? null : Number(item.pieceWeight), shape: item.shape, clarity: item.clarity, heat: item.heat };
    return {
      itemId: item.id,
      label: item.variety,
      subject: `Enquiry: ${item.variety}`,
      rows: matchSuppliers({ id: item.id, ...wanted }, matchInput, request.id).map((m) => ({
        supplierId: m.supplierId,
        name: m.name,
        strength: m.strength,
        reasons: m.reasons.map((r) => (r.kind === "lots" ? { ...r, last: r.last.toISOString() } : r)),
        contact: isAdmin ? (contactOf.get(m.supplierId) ?? null) : null,
        message: enquiryText(m.name, [wanted]),
      })),
    };
  });
  const today = todayInColombo();
  const commentsOn = (submissionId: string | null): AdminComment[] =>
    request.comments.filter((c) => c.submissionId === submissionId).map((c) => ({ id: c.id, fromBuyer: c.fromBuyer, authorName: c.authorName, body: c.body, at: c.createdAt.toISOString() }));
  const counts = SUBMISSION_STATUSES.map((s) => ({ status: s, n: request.submissions.filter((x) => x.status === s).length })).filter((c) => c.n > 0);

  return (
    <div>
      <BackLink href={`/admin/external-buyers/${request.buyer.id}`} label={t("backTo", { name: request.buyer.name })} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{request.title ?? t("requestOf", { name: request.buyer.name })}</h1>
          <p className="mt-1 text-sm text-charcoal/65">
            <Link href={`/admin/external-buyers/${request.buyer.id}`} className="hover:text-gold-deep">{request.buyer.name}</Link>
            {request.buyer.country && ` · ${request.buyer.country}`} · {t("opened", { date: f.date(request.openedOn) })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <RequestStatusPicker id={request.id} value={request.status} />
          <LinkButton href={`/admin/external-buyers/requests/${request.id}/edit`} size="sm" variant="outline">{t("common.edit")}</LinkButton>
          <DeleteRequest id={request.id} />
        </div>
      </div>

      <section className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
                <th className="py-2 pr-4">{t("request.variety")}</th>
                <th className="py-2 pr-4">{t("request.amount")}</th>
                <th className="py-2 pr-4">{t("request.shape")}</th>
                <th className="py-2 pr-4">{t("request.clarity")}</th>
                <th className="py-2">{t("request.heat")}</th>
              </tr>
            </thead>
            <tbody>
              {request.items.map((item) => (
                <tr key={item.id} className="border-b border-border-subtle/60 last:border-0">
                  <td className="py-2 pr-4 text-charcoal">{item.variety}</td>
                  <td className="py-2 pr-4 tabular-nums text-charcoal">{f.quantity({ amount: Number(item.amount), unit: item.unit, pieceWeight: item.pieceWeight == null ? null : Number(item.pieceWeight) })}</td>
                  <td className="py-2 pr-4 text-charcoal/80">{item.shape ?? t("request.any")}</td>
                  <td className="py-2 pr-4 text-charcoal/80">{item.clarity ?? t("request.any")}</td>
                  <td className="py-2 text-charcoal/80">{f.heat(item.heat) ?? t("request.any")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-charcoal">
          <span className="text-charcoal/65">{t("request.budget")}: </span>{request.budget == null ? t("openBudget") : f.money(Number(request.budget), request.budgetCurrency)}
        </p>
        {request.note && <p className="mt-2 whitespace-pre-line text-sm text-charcoal/80">{request.note}</p>}
        <h2 className="mt-5 text-sm font-medium text-charcoal">{t("request.buyerMedia")}</h2>
        <div className="mt-2">
          <ExternalMediaGallery owner={{ requestId: request.id }} items={request.media.map((m) => ({ id: m.id, url: m.url, type: m.type, fileName: m.fileName, certificate: m.certificate }))} />
        </div>
        <AdminCommentThread requestId={request.id} submissionId={null} comments={commentsOn(null)} compact />
      </section>

      {matchTabs.length > 0 && <SupplierMatches tabs={matchTabs} linkSuppliers={isAdmin} />}

      <ShareLinks
        requestId={request.id}
        lockAfter={SHARE_LOCK_AFTER}
        shares={request.shares.map((sh) => ({
          id: sh.id,
          url: `${SITE_URL}/shared/${sh.token}`,
          code: sh.code,
          maxOpens: sh.maxOpens,
          opens: sh.opens,
          expiresOn: sh.expiresAt ? sh.expiresAt.toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" }) : null,
          state: shareState(sh),
          showSubmissions: sh.showSubmissions,
          showPrices: sh.showPrices,
          showRejected: sh.showRejected,
          lastOpenedAt: sh.lastOpenedAt ? sh.lastOpenedAt.toISOString() : null,
          failedTries: sh.failedTries,
          buyerEmail: sh.buyerEmail,
          visitCount: sh._count.visits,
          visits: sh.visits.map((v) => ({ id: v.id, at: v.at.toISOString(), ok: v.ok, where: [v.city, v.country].filter(Boolean).join(", ") || null, ip: v.ip, device: v.device })),
        }))}
      />

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl text-charcoal">{t("request.submissions")}</h2>
          {counts.length > 0 && <p className="mt-1 text-xs text-charcoal/65">{counts.map((c) => t("statusCount", { count: c.n, status: t(`submissionStatus.${c.status}`) })).join(" · ")}</p>}
        </div>
        <SubmissionDialog requestId={request.id} today={today} defaultCurrency={request.budgetCurrency} suppliers={suppliers} />
      </div>
      {request.submissions.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-charcoal/65">{t("request.noSubmissions")}</p>
      ) : (
        <ul className="mt-3 space-y-4">
          {request.submissions.map((s, i) => (
            <li key={s.id} className="rounded-xl border border-border-subtle bg-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-charcoal">
                    {s.description ?? t("request.submissionN", { number: request.submissions.length - i })}
                    <Badge className={`ml-2 ${SUBMISSION_STATUS_STYLES[s.status]}`}>{t(`submissionStatus.${s.status}`)}</Badge>
                  </p>
                  {s.buyerResponse && <div className="mt-1.5"><BuyerResponseBadge response={s.buyerResponse} at={s.buyerRespondedAt?.toISOString() ?? null} /></div>}
                  <p className="mt-1 text-xs text-charcoal/65">
                    {t("request.sent", { date: f.date(s.submittedOn) })} · {s.price == null ? t("request.noPrice") : t("request.offered", { price: f.money(Number(s.price), s.currency) })}
                    {s.askingPrice != null && ` · ${t("request.asking", { price: f.money(Number(s.askingPrice), s.currency) })}`}
                    {s.price != null && s.askingPrice != null && ` · ${t("request.margin", { amount: f.money(Number(s.price) - Number(s.askingPrice), s.currency) })}`}
                    {s.supplier && (
                      <>
                        {" · "}
                        {t("supplier.from")}{" "}
                        {isAdmin ? <Link href={`/admin/suppliers/${s.supplier.id}`} className="text-gold-deep hover:underline">{s.supplier.name}</Link> : s.supplier.name}
                      </>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <SubmissionStatusPicker id={s.id} value={s.status} />
                  <SubmissionDialog
                    requestId={request.id}
                    today={today}
                    defaultCurrency={request.budgetCurrency}
                    suppliers={suppliers}
                    initial={{
                      id: s.id,
                      submittedOn: toDateInput(s.submittedOn),
                      status: s.status,
                      description: s.description,
                      price: s.price == null ? "" : String(Number(s.price)),
                      askingPrice: s.askingPrice == null ? "" : String(Number(s.askingPrice)),
                      media: s.media.map((m) => ({ id: m.id, url: m.url, type: m.type, fileName: m.fileName, certificate: m.certificate })),
                      currency: s.currency,
                      note: s.note,
                      supplier: s.supplier,
                    }}
                  />
                  <DeleteSubmission id={s.id} />
                </div>
              </div>
              {s.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/80">{s.note}</p>}
              <div className="mt-4">
                <ExternalMediaGallery owner={{ submissionId: s.id }} items={s.media.map((m) => ({ id: m.id, url: m.url, type: m.type, fileName: m.fileName, certificate: m.certificate }))} />
              </div>
              <AdminCommentThread requestId={request.id} submissionId={s.id} comments={commentsOn(s.id)} compact />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
