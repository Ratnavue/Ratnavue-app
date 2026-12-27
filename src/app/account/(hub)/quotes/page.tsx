import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "@/components/ui/MarketLink";
import { MessageCircle } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUnreadCountsFor } from "@/lib/chat";
import { CATALOG_QUOTE_WHERE, hubWords, quoteLabel } from "@/lib/account-hub";
import { QuoteStatusBadge } from "@/components/ui/Badge";
import { formatPrice } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.quotes");
  return { title: t("title") };
}

export default async function AccountQuotesPage() {
  const session = await auth();
  if (!session?.user) return null;

  const quotes = await prisma.quoteRequest.findMany({
    // Quotes on catalog items only — custom designs (a commissioned piece, a
    // gem you configured) are listed under Custom Designs.
    where: { userId: session.user.id, ...CATALOG_QUOTE_WHERE },
    orderBy: { createdAt: "desc" },
    include: { gemstone: true, jewelry: true },
  });
  const [t, locale] = await Promise.all([getTranslations("account"), getLocale()]);
  const words = hubWords(t);
  const unreadCounts = await getUnreadCountsFor(quotes.map((q) => ({ requestType: "quote" as const, requestId: q.id })), "CUSTOMER");

  return (
    <div className="w-full">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
      <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("quotes.title")}</h1>

      {quotes.length === 0 ? (
        <p className="mt-10 text-charcoal/60">
          {t.rich("quotes.empty", {
            gems: (chunks) => <Link href="/gems" className="underline">{chunks}</Link>,
            jewelry: (chunks) => <Link href="/jewelry" className="underline">{chunks}</Link>,
          })}
        </p>
      ) : (
        <div className="mt-8 space-y-4">
          {quotes.map((q, i) => {
            const label = quoteLabel(q, words);
            const unread = unreadCounts[i];
            return (
              <Link
                key={q.id}
                href={`/account/quotes/${q.id}`}
                className="block rounded-xl border border-border-subtle bg-surface p-5 transition-colors hover:border-gold/40"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-serif text-lg text-charcoal">{label}</p>
                    <p className="mt-1 text-xs text-charcoal/65">
                      {t("submitted", { date: q.createdAt.toLocaleDateString(locale) })} · {t("qty", { count: q.quantity })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {unread > 0 && (
                      <span className="flex items-center gap-1 rounded-full bg-gold px-2 py-0.5 text-[11px] font-medium text-night">
                        <MessageCircle size={11} /> {unread}
                      </span>
                    )}
                    <QuoteStatusBadge status={q.status} />
                  </div>
                </div>
                {q.quotedPrice != null && (
                  <div className="mt-3 flex items-baseline justify-between border-t border-border-subtle pt-3">
                    <p className="font-serif text-xl text-charcoal">{formatPrice(q.quotedPrice)}</p>
                    {q.quoteValidUntil && (
                      <p className="text-xs text-charcoal/65">{t("validUntil", { date: q.quoteValidUntil.toLocaleDateString(locale) })}</p>
                    )}
                  </div>
                )}
                {q.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/70">&ldquo;{q.note}&rdquo;</p>}
                {q.adminNotes && (
                  <div className="mt-3 rounded-lg bg-ivory-soft p-3 text-sm text-charcoal/75">
                    <p className="text-xs uppercase tracking-wide text-charcoal/65">{t("fromUs")}</p>
                    <p className="mt-1 whitespace-pre-line">{q.adminNotes}</p>
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
