import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { ExternalMediaGallery } from "@/components/admin/external-buyers/ExternalMedia";
import {
  DeleteRequest,
  DeleteSubmission,
  RequestStatusPicker,
  SubmissionDialog,
  SubmissionStatusPicker,
} from "@/components/admin/external-buyers/SubmissionForms";
import { ShareLinks } from "@/components/admin/external-buyers/ShareLinks";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { SUBMISSION_STATUSES, SUBMISSION_STATUS_LABELS, SUBMISSION_STATUS_STYLES, formatAmount, formatMoney } from "@/lib/external-buyers-shared";
import { ledgerDate, toDateInput, todayInColombo } from "@/lib/trade-shared";
import { shareState } from "@/lib/external-share";
import { SITE_URL } from "@/lib/seo";

export default async function ExternalRequestPage({ params }: PageProps<"/admin/external-buyers/requests/[requestId]">) {
  const { requestId } = await params;
  const request = await prisma.externalRequest.findUnique({
    where: { id: requestId },
    include: {
      buyer: { select: { id: true, name: true, country: true } },
      items: { orderBy: { sortOrder: "asc" } },
      media: { orderBy: { sortOrder: "asc" } },
      submissions: { orderBy: [{ submittedOn: "desc" }, { createdAt: "desc" }], include: { media: { orderBy: { sortOrder: "asc" } } } },
      shares: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!request) notFound();
  const today = todayInColombo();
  const counts = SUBMISSION_STATUSES.map((s) => ({ status: s, n: request.submissions.filter((x) => x.status === s).length })).filter((c) => c.n > 0);

  return (
    <div>
      <BackLink href={`/admin/external-buyers/${request.buyer.id}`} label={`Back to ${request.buyer.name}`} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-charcoal">{request.title ?? `${request.buyer.name}'s request`}</h1>
          <p className="mt-1 text-sm text-charcoal/65">
            <Link href={`/admin/external-buyers/${request.buyer.id}`} className="hover:text-gold-deep">{request.buyer.name}</Link>
            {request.buyer.country && ` · ${request.buyer.country}`} · Opened {ledgerDate(request.openedOn)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <RequestStatusPicker id={request.id} value={request.status} />
          <LinkButton href={`/admin/external-buyers/requests/${request.id}/edit`} size="sm" variant="outline">Edit</LinkButton>
          <DeleteRequest id={request.id} />
        </div>
      </div>

      <section className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
                <th className="py-2 pr-4">Variety</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 pr-4">Shape</th>
                <th className="py-2">Expected clarity</th>
              </tr>
            </thead>
            <tbody>
              {request.items.map((item) => (
                <tr key={item.id} className="border-b border-border-subtle/60 last:border-0">
                  <td className="py-2 pr-4 text-charcoal">{item.variety}</td>
                  <td className="py-2 pr-4 tabular-nums text-charcoal">{formatAmount(Number(item.amount), item.unit)}</td>
                  <td className="py-2 pr-4 text-charcoal/80">{item.shape ?? "Any"}</td>
                  <td className="py-2 text-charcoal/80">{item.clarity ?? "Any"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-charcoal">
          <span className="text-charcoal/65">Budget: </span>{formatMoney(request.budget == null ? null : Number(request.budget), request.budgetCurrency)}
        </p>
        {request.note && <p className="mt-2 whitespace-pre-line text-sm text-charcoal/80">{request.note}</p>}
        <h2 className="mt-5 text-sm font-medium text-charcoal">The buyer&apos;s photos and videos</h2>
        <div className="mt-2">
          <ExternalMediaGallery owner={{ requestId: request.id }} items={request.media.map((m) => ({ id: m.id, url: m.url, type: m.type }))} />
        </div>
      </section>

      <ShareLinks
        requestId={request.id}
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
          lastOpened: sh.lastOpenedAt ? sh.lastOpenedAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" }) : null,
        }))}
      />

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl text-charcoal">Submissions</h2>
          {counts.length > 0 && <p className="mt-1 text-xs text-charcoal/65">{counts.map((c) => `${c.n} ${SUBMISSION_STATUS_LABELS[c.status].toLowerCase()}`).join(" · ")}</p>}
        </div>
        <SubmissionDialog requestId={request.id} today={today} defaultCurrency={request.budgetCurrency} />
      </div>
      {request.submissions.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-charcoal/65">Nothing offered yet. Add a submission for each stone or parcel you send the buyer.</p>
      ) : (
        <ul className="mt-3 space-y-4">
          {request.submissions.map((s, i) => (
            <li key={s.id} className="rounded-xl border border-border-subtle bg-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-charcoal">
                    {s.description ?? `Submission ${request.submissions.length - i}`}
                    <Badge className={`ml-2 ${SUBMISSION_STATUS_STYLES[s.status]}`}>{SUBMISSION_STATUS_LABELS[s.status]}</Badge>
                  </p>
                  <p className="mt-1 text-xs text-charcoal/65">
                    Sent {ledgerDate(s.submittedOn)} · {formatMoney(s.price == null ? null : Number(s.price), s.currency, "No price given")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <SubmissionStatusPicker id={s.id} value={s.status} />
                  <SubmissionDialog
                    requestId={request.id}
                    today={today}
                    defaultCurrency={request.budgetCurrency}
                    initial={{
                      id: s.id,
                      submittedOn: toDateInput(s.submittedOn),
                      status: s.status,
                      description: s.description,
                      price: s.price == null ? "" : String(Number(s.price)),
                      currency: s.currency,
                      note: s.note,
                    }}
                  />
                  <DeleteSubmission id={s.id} />
                </div>
              </div>
              {s.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/80">{s.note}</p>}
              <div className="mt-4">
                <ExternalMediaGallery owner={{ submissionId: s.id }} items={s.media.map((m) => ({ id: m.id, url: m.url, type: m.type }))} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
