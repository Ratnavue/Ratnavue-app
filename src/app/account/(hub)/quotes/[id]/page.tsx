import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { pollChatMessages } from "@/actions/chat";
import { QuoteStatusBadge } from "@/components/ui/Badge";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { BackLink } from "@/components/admin/BackLink";
import { formatPrice } from "@/lib/utils";
import { hubWords, quoteLabel } from "@/lib/account-hub";
import { markNotificationsReadForRequest } from "@/lib/notifications";

export default async function AccountQuoteDetailPage({ params }: PageProps<"/account/quotes/[id]">) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user) notFound();

  const quote = await prisma.quoteRequest.findUnique({
    where: { id },
    include: { gemstone: true, jewelry: true },
  });
  // Same "not found" whether the id is wrong or belongs to someone else
  // — never confirms a guessed id exists but isn't theirs.
  if (!quote || quote.userId !== session.user.id) notFound();

  const [t, locale] = await Promise.all([getTranslations("account"), getLocale()]);
  const label = quoteLabel(quote, hubWords(t));
  const referenceImages = (quote.referenceImages as string[] | null) ?? [];

  const [openCart, initialMessages] = await Promise.all([
    prisma.cart.findFirst({ where: { userId: session.user.id, status: "OPEN" }, include: { items: true } }),
    pollChatMessages("quote", id),
    markNotificationsReadForRequest("quote", id, session.user.id),
  ]);

  return (
    <div className="w-full">
      <BackLink
        href={quote.configuredSpec || quote.productType === "CUSTOM" ? "/account/custom-designs" : "/account/quotes"}
        label={quote.configuredSpec || quote.productType === "CUSTOM" ? t("quotes.backToDesigns") : t("quotes.backToQuotes")}
      />
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-gold-deep">{t("quotes.kicker")}</p>
          <h1 className="mt-2 font-serif text-3xl text-charcoal">{label}</h1>
        </div>
        <QuoteStatusBadge status={quote.status} />
      </div>

      <div className="mt-8 space-y-6">
        <div className="rounded-xl border border-border-subtle bg-surface p-5">
          <p className="text-xs uppercase tracking-wide text-charcoal/65">{t("details")}</p>
          <p className="mt-1 text-sm text-charcoal/60">{t("submitted", { date: quote.createdAt.toLocaleDateString(locale) })} · {t("qty", { count: quote.quantity })}</p>
          {quote.quotedPrice != null && (
            <div className="mt-3 flex items-baseline justify-between border-t border-border-subtle pt-3">
              <p className="font-serif text-xl text-charcoal">{formatPrice(quote.quotedPrice)}</p>
              {quote.quoteValidUntil && <p className="text-xs text-charcoal/65">{t("validUntil", { date: quote.quoteValidUntil.toLocaleDateString(locale) })}</p>}
            </div>
          )}
          {quote.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/70">&ldquo;{quote.note}&rdquo;</p>}
          {quote.adminNotes && (
            <div className="mt-3 rounded-lg bg-ivory-soft p-3 text-sm text-charcoal/75">
              <p className="text-xs uppercase tracking-wide text-charcoal/65">{t("fromUs")}</p>
              <p className="mt-1 whitespace-pre-line">{quote.adminNotes}</p>
            </div>
          )}
          {referenceImages.length > 0 && (
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border-subtle pt-4 sm:grid-cols-4">
              {referenceImages.map((src) => (
                <a key={src} href={src} target="_blank" rel="noreferrer" className="relative block aspect-square overflow-hidden rounded-lg border border-border-subtle">
                  <Image src={src} alt={t("quotes.referenceImage")} fill sizes="150px" className="object-cover" />
                </a>
              ))}
            </div>
          )}
        </div>

        <ChatPanel
          requestType="quote"
          requestId={id}
          currentUserId={session.user.id}
          initialMessages={initialMessages}
          hasOpenCart={!!openCart && openCart.items.length > 0}
          allowVideoCallRequest
        />
      </div>
    </div>
  );
}
