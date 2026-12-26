import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { ShareCodeForm } from "@/components/shared/ShareCodeForm";
import { BuyerEmailBox, CommentThread, OfferReaction, type SharedComment } from "@/components/shared/BuyerFeedback";
import { Badge } from "@/components/ui/Badge";
import { hasSharePass, shareState } from "@/lib/external-share";
import { SUBMISSION_STATUS_STYLES, externalFileKind, externalFormatters, type ExternalFileKind } from "@/lib/external-buyers-shared";

// A request shared with the external buyer it belongs to (see
// lib/external-share.ts). Only what the share allows: never the notes kept
// on it, or anything about the buyer.

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sharedRequest");
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-5xl px-5 pb-20 pt-10 sm:px-8">{children}</div>;
}

type GalleryItem = { id: string; url: string; kind: ExternalFileKind; fileName: string | null; certificate: boolean };

/** Photos and videos as tiles; PDFs and certificates as links to open. */
function Gallery({ items, words }: { items: GalleryItem[]; words: { certificate: string; pdf: string } }) {
  if (items.length === 0) return null;
  const files = items.filter((m) => m.certificate || m.kind === "PDF");
  const tiles = items.filter((m) => !files.includes(m));
  return (
    <>
    {files.length > 0 && (
      <ul className="mt-3 flex flex-wrap gap-2">
        {files.map((m) => (
          <li key={m.id}>
            <a href={m.url} target="_blank" rel="noopener noreferrer" className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1 text-xs hover:underline ${m.certificate ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-border-subtle bg-surface text-charcoal"}`}>
              <span className="font-medium">{m.certificate ? words.certificate : words.pdf}</span>
              {m.fileName && <span className="max-w-56 truncate text-charcoal/65">{m.fileName}</span>}
            </a>
          </li>
        ))}
      </ul>
    )}
    {tiles.length > 0 && (
    <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {tiles.map((m) => (
        <li key={m.id} className="overflow-hidden rounded-lg border border-border-subtle bg-charcoal/5">
          {m.kind === "VIDEO" ? (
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
    )}
    </>
  );
}

export default async function SharedRequestPage({ params }: PageProps<"/shared/[token]">) {
  const [{ token }, t, locale] = await Promise.all([params, getTranslations("sharedRequest"), getLocale()]);
  if (token.length > 64) notFound();
  const f = externalFormatters(locale, t);
  const share = await prisma.externalRequestShare.findUnique({ where: { token } });
  if (!share) notFound();

  const state = shareState(share);
  if (state === "expired") {
    return (
      <Shell>
        <h1 className="font-serif text-3xl text-charcoal">{t("expiredTitle")}</h1>
        <p className="mt-2 text-charcoal/70">{t("askForNew")}</p>
      </Shell>
    );
  }
  if (state === "paused") {
    return (
      <Shell>
        <h1 className="font-serif text-3xl text-charcoal">{t("pausedTitle")}</h1>
        <p className="mt-2 text-charcoal/70">{t("pausedNotice")}</p>
      </Shell>
    );
  }
  if (!(await hasSharePass(share))) {
    return (
      <Shell>
        <div className="mx-auto max-w-sm rounded-xl border border-border-subtle bg-surface p-6">
          <h1 className="font-serif text-2xl text-charcoal">{t("eyebrow")}</h1>
          {state === "used-up" ? (
            <p className="mt-2 text-sm text-charcoal/70">{t("usedUpNotice")}</p>
          ) : state === "locked" ? (
            <p className="mt-2 text-sm text-charcoal/70">{t("lockedNotice")}</p>
          ) : (
            <>
              <p className="mt-2 text-sm text-charcoal/70">{t("enterCodeIntro")}</p>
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
        // What the seller asks, and who they are, stay in the back office.
        omit: { askingPrice: true, supplierId: true, note: true },
      },
      // Never who on the shop's side wrote a reply.
      comments: { orderBy: { createdAt: "asc" }, select: { id: true, submissionId: true, fromBuyer: true, body: true, createdAt: true } },
    },
  });
  if (!request) notFound();
  // Files open through this link only (app/shared/[token]/file), never at
  // their stored address, so they can't be passed on without the code.
  const guarded = <T extends { id: string; url: string; type: string }>(items: T[]) => items.map((m) => ({ ...m, kind: externalFileKind(m), url: `/shared/${token}/file/${m.id}` }));
  const submissions = request.submissions.map((s) => ({ ...s, media: guarded(s.media) }));
  const requestMedia = guarded(request.media);
  const fileWords = { certificate: t("certificate"), pdf: t("pdf") };
  // Notes on offers this link doesn't show stay out of it.
  const shownIds = new Set(submissions.map((s) => s.id));
  const commentsOn = (submissionId: string | null): SharedComment[] =>
    request.comments.filter((c) => c.submissionId === submissionId && (submissionId === null || shownIds.has(submissionId))).map((c) => ({ id: c.id, fromBuyer: c.fromBuyer, body: c.body, at: c.createdAt.toISOString() }));

  return (
    <Shell>
      <p className="text-xs uppercase tracking-[0.2em] text-gold-deep">{t("eyebrow")}</p>
      <h1 className="mt-1 font-serif text-3xl text-charcoal">{request.title ?? t("heading")}</h1>
      <p className="mt-1 text-sm text-charcoal/65">{t("since", { date: f.date(request.openedOn) })}</p>

      <section className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wide text-charcoal/65">
                <th className="py-2 pr-4">{t("variety")}</th>
                <th className="py-2 pr-4">{t("amount")}</th>
                <th className="py-2 pr-4">{t("shape")}</th>
                <th className="py-2 pr-4">{t("clarity")}</th>
                <th className="py-2">{t("heatLabel")}</th>
              </tr>
            </thead>
            <tbody>
              {request.items.map((item) => (
                <tr key={item.id} className="border-b border-border-subtle/60 last:border-0">
                  <td className="py-2 pr-4 text-charcoal">{item.variety}</td>
                  <td className="py-2 pr-4 tabular-nums text-charcoal">{f.quantity({ amount: Number(item.amount), unit: item.unit, pieceWeight: item.pieceWeight == null ? null : Number(item.pieceWeight) })}</td>
                  <td className="py-2 pr-4 text-charcoal/80">{item.shape ?? t("any")}</td>
                  <td className="py-2 pr-4 text-charcoal/80">{item.clarity ?? t("any")}</td>
                  <td className="py-2 text-charcoal/80">{f.heat(item.heat) ?? t("any")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {share.showPrices && (
          <p className="mt-4 text-sm text-charcoal"><span className="text-charcoal/65">{t("budget")}: </span>{request.budget == null ? t("openBudget") : f.money(Number(request.budget), request.budgetCurrency)}</p>
        )}
        {requestMedia.length > 0 && (
          <>
            <h2 className="mt-5 text-sm font-medium text-charcoal">{t("yourMedia")}</h2>
            <Gallery items={requestMedia} words={fileWords} />
          </>
        )}
      </section>

      {share.showSubmissions && (
        <section className="mt-8">
          <h2 className="font-serif text-2xl text-charcoal">{t("found")}</h2>
          {submissions.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-charcoal/65">{t("nothingYet")}</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {submissions.map((s, i) => (
                <li key={s.id} className="rounded-xl border border-border-subtle bg-surface p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-medium text-charcoal">{s.description ?? t("offer", { number: submissions.length - i })}</p>
                    <Badge className={SUBMISSION_STATUS_STYLES[s.status]}>{t(`status.${s.status}`)}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-charcoal/65">
                    {f.date(s.submittedOn)}
                    {share.showPrices && s.price != null && ` · ${f.money(Number(s.price), s.currency)}`}
                  </p>
                  <Gallery items={s.media} words={fileWords} />
                  {s.status !== "REJECTED" && <OfferReaction token={token} submissionId={s.id} response={s.buyerResponse} />}
                  <CommentThread token={token} submissionId={s.id} comments={commentsOn(s.id)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="mt-8 rounded-xl border border-border-subtle bg-surface p-5">
        <h2 className="font-serif text-xl text-charcoal">{t("feedback.requestTitle")}</h2>
        <p className="mt-1 text-sm text-charcoal/65">{t("feedback.requestIntro")}</p>
        <CommentThread token={token} submissionId={null} comments={commentsOn(null)} />
      </section>
      <BuyerEmailBox token={token} email={share.buyerEmail} />
    </Shell>
  );
}
