import { notFound } from "next/navigation";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { pollChatMessages } from "@/actions/chat";
import { QuoteStatusBadge } from "@/components/ui/Badge";
import { QuoteStatusForm } from "@/components/admin/QuoteStatusForm";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { BackLink } from "@/components/admin/BackLink";
import { formatPrice } from "@/lib/utils";

export default async function AdminSourcingDetailPage({ params }: PageProps<"/admin/sourcing/[id]">) {
  const { id } = await params;
  const [request, session, t, locale] = await Promise.all([
    prisma.sourcingRequest.findUnique({ where: { id }, include: { user: true, order: true } }),
    auth(),
    getTranslations("admin.requests"),
    getLocale(),
  ]);

  if (!request) notFound();

  const [openCart, initialMessages] = await Promise.all([
    prisma.cart.findFirst({ where: { userId: request.userId, status: "OPEN" }, include: { items: true } }),
    pollChatMessages("sourcing", id),
  ]);

  return (
    <div className="max-w-6xl">
      <BackLink href="/admin/sourcing" label={t("sourcing.back")} />
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-3xl text-charcoal">{t("sourcing.heading")}</h1>
        <QuoteStatusBadge status={request.status} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <p className="text-xs uppercase tracking-wide text-charcoal/45">{t("sourcing.details")}</p>
            <p className="mt-1 text-charcoal">{request.mineralDescription}</p>
            <div className="mt-1 flex flex-wrap gap-x-4 text-sm text-charcoal/60">
              {request.approxSize && <span>{t("sourcing.size", { value: request.approxSize })}</span>}
              {request.approxCut && <span>{t("sourcing.cut", { value: request.approxCut })}</span>}
              {request.approxColor && <span>{t("sourcing.colour", { value: request.approxColor })}</span>}
            </div>
            <p className="mt-2 text-xs text-charcoal/45">{t("shared.submittedOn", { date: request.createdAt.toLocaleString(locale) })}</p>
            {request.quotedPrice != null && (
              <div className="mt-3 flex items-baseline justify-between border-t border-border-subtle pt-3">
                <p className="font-serif text-lg text-charcoal">{formatPrice(request.quotedPrice)}</p>
                {request.quoteValidUntil && (
                  <p className="text-xs text-charcoal/45">{t("shared.validUntil", { date: request.quoteValidUntil.toLocaleDateString(locale) })}</p>
                )}
              </div>
            )}
          </div>

          {request.notes && (
            <div className="rounded-xl border border-border-subtle bg-surface p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs uppercase tracking-wide text-charcoal/45">{t("sourcing.customerNotes")}</p>
                {request.noteFlaggedForPrice && (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs text-amber-800">{t("shared.priceOffer")}</span>
                )}
              </div>
              <p className="mt-2 text-sm text-charcoal">{request.notes}</p>
            </div>
          )}

          {session?.user && (
            <ChatPanel
              requestType="sourcing"
              requestId={request.id}
              currentUserId={session.user.id}
              initialMessages={initialMessages}
              hasOpenCart={!!openCart && openCart.items.length > 0}
              allowVideoCallRequest
            />
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-border-subtle bg-surface p-5">
            <p className="text-xs uppercase tracking-wide text-charcoal/45">{t("shared.customer")}</p>
            <p className="mt-1 text-charcoal">{request.user.name}</p>
            <p className="text-sm text-charcoal/60">{request.user.email}</p>
            {request.user.phone && <p className="text-sm text-charcoal/60">{request.user.phone}</p>}
            <Link href={`/admin/customers/${request.user.id}`} className="mt-2 inline-block text-xs text-gold underline">
              {t("shared.history")}
            </Link>
          </div>

          <QuoteStatusForm
            id={request.id}
            kind="sourcing"
            currentStatus={request.status}
            currentAdminNotes={request.adminNotes ?? ""}
            currentQuotedPrice={request.quotedPrice}
            currentQuoteValidUntil={request.quoteValidUntil?.toISOString() ?? null}
          />

          {request.order ? (
            <div className="rounded-xl border border-border-subtle bg-surface p-5">
              <p className="text-xs uppercase tracking-wide text-charcoal/45">{t("sourcing.order")}</p>
              <Link href={`/admin/orders/${request.order.id}`} className="mt-1 inline-block text-sm text-gold-deep underline">
                {t("sourcing.viewOrder", { number: request.order.orderNumber })}
              </Link>
            </div>
          ) : (
            <div className="rounded-xl border border-border-subtle bg-surface p-5">
              <p className="text-xs uppercase tracking-wide text-charcoal/45">{t("sourcing.order")}</p>
              <p className="mt-1 text-sm text-charcoal/60">{t("sourcing.buildIntro")}</p>
              <Link href={`/admin/sourcing/${request.id}/build-order`} className="mt-2 inline-block text-sm text-gold-deep underline">
                {t("sourcing.build")}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
