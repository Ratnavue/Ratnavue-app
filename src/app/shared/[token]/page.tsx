import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ShareCodeForm } from "@/components/shared/ShareCodeForm";
import { Badge } from "@/components/ui/Badge";
import { hasSharePass, shareState } from "@/lib/external-share";
import { SUBMISSION_STATUS_LABELS, SUBMISSION_STATUS_STYLES, formatAmount, formatMoney } from "@/lib/external-buyers-shared";
import { ledgerDate } from "@/lib/trade-shared";

// A request shared with the external buyer it belongs to (see
// lib/external-share.ts). Only what the share allows: never the notes kept
// on it, or anything about the buyer.

export const metadata: Metadata = { title: "Your gem request", robots: { index: false, follow: false } };

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-5xl px-5 pb-20 pt-10 sm:px-8">{children}</div>;
}

function Gallery({ items }: { items: { id: string; url: string; type: string }[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((m) => (
        <li key={m.id} className="overflow-hidden rounded-lg border border-border-subtle bg-charcoal/5">
          {m.type === "VIDEO" ? (
            <video src={m.url} controls playsInline preload="metadata" className="aspect-square w-full bg-night object-contain" />
          ) : (
            <a href={m.url} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- shown as stored, like the back office */}
              <img src={m.url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

export default async function SharedRequestPage({ params }: PageProps<"/shared/[token]">) {
  const { token } = await params;
  if (token.length > 64) notFound();
  const share = await prisma.externalRequestShare.findUnique({ where: { token } });
  if (!share) notFound();

  const state = shareState(share);
  if (state === "expired") {
    return (
      <Shell>
        <h1 className="font-serif text-3xl text-charcoal">This link has expired</h1>
        <p className="mt-2 text-charcoal/70">Please ask us for a new one.</p>
      </Shell>
    );
  }
  if (!(await hasSharePass(share))) {
    return (
      <Shell>
        <div className="mx-auto max-w-sm rounded-xl border border-border-subtle bg-surface p-6">
          <h1 className="font-serif text-2xl text-charcoal">Your gem request</h1>
          {state === "used-up" ? (
            <p className="mt-2 text-sm text-charcoal/70">This link has been opened as many times as allowed. Please ask us for a new one.</p>
          ) : (
            <>
              <p className="mt-2 text-sm text-charcoal/70">Enter the code we sent you with this link.</p>
              <ShareCodeForm token={token} />
            </>
          )}
        </div>
      </Shell>
    );
  }

  const request = await prisma.externalRequest.findUnique({
    where: { id: share.requestId },
    include: {
      items: { orderBy: { sortOrder: "asc" } },
      media: { orderBy: { sortOrder: "asc" } },
      submissions: {
        where: share.showRejected ? {} : { status: { not: "REJECTED" } },
        orderBy: [{ submittedOn: "desc" }, { createdAt: "desc" }],
        // None at all when the share leaves them out.
        take: share.showSubmissions ? undefined : 0,
        include: { media: { orderBy: { sortOrder: "asc" } } },
      },
    },
  });
  if (!request) notFound();
  const submissions = request.submissions;

  return (
    <Shell>
      <p className="text-xs uppercase tracking-[0.2em] text-gold-deep">Your gem request</p>
      <h1 className="mt-1 font-serif text-3xl text-charcoal">{request.title ?? "What you asked us to find"}</h1>
      <p className="mt-1 text-sm text-charcoal/65">Since {ledgerDate(request.openedOn)}</p>

      <section className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
                <th className="py-2 pr-4">Variety</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 pr-4">Shape</th>
                <th className="py-2">Clarity</th>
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
        {share.showPrices && (
          <p className="mt-4 text-sm text-charcoal"><span className="text-charcoal/65">Budget: </span>{formatMoney(request.budget == null ? null : Number(request.budget), request.budgetCurrency)}</p>
        )}
        {request.media.length > 0 && (
          <>
            <h2 className="mt-5 text-sm font-medium text-charcoal">Your photos and videos</h2>
            <Gallery items={request.media} />
          </>
        )}
      </section>

      {share.showSubmissions && (
        <section className="mt-8">
          <h2 className="font-serif text-2xl text-charcoal">What we found for you</h2>
          {submissions.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-charcoal/65">Nothing yet. We&apos;ll add stones here as we find them.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {submissions.map((s, i) => (
                <li key={s.id} className="rounded-xl border border-border-subtle bg-surface p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-medium text-charcoal">{s.description ?? `Offer ${submissions.length - i}`}</p>
                    <Badge className={SUBMISSION_STATUS_STYLES[s.status]}>{SUBMISSION_STATUS_LABELS[s.status]}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-charcoal/65">
                    {ledgerDate(s.submittedOn)}
                    {share.showPrices && s.price != null && ` · ${formatMoney(Number(s.price), s.currency)}`}
                  </p>
                  <Gallery items={s.media} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </Shell>
  );
}
