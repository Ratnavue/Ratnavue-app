import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { pageMetadata } from "@/lib/seo";
import { PAGE_SEO, fill } from "@/lib/seo-copy";
import { notFound } from "next/navigation";
import Link from "@/components/ui/MarketLink";
import { Gavel } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { getPageVisibility, marketVisibilityKey } from "@/lib/page-visibility";
import { getMarket } from "@/lib/market";
import { getAuctionDisplayState, auctionItemLabel, highestBid, minimumNextBid } from "@/lib/auctions";
import { MediaGallery } from "@/components/catalog/MediaGallery";
import { BidForm } from "@/components/auction/BidForm";
import { AuctionCountdown } from "@/components/auction/AuctionCountdown";
import { Reveal } from "@/components/layout/Reveal";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { formatPrice } from "@/lib/utils";

async function loadAuction(id: string) {
  return prisma.auction.findUnique({
    where: { id },
    include: {
      gemstone: { include: { media: true } },
      jewelry: { include: { media: true } },
      bids: { orderBy: { amount: "desc" } },
    },
  });
}

export async function generateMetadata({ params }: PageProps<"/auction/[id]">): Promise<Metadata> {
  const visibility = await getPageVisibility(marketVisibilityKey("auction", await getMarket()));
  if (visibility === "HIDDEN") return {};
  const { id } = await params;
  const auction = await loadAuction(id);
  if (!auction) return {};
  const item = auctionItemLabel(auction);
  return pageMetadata({
    title: fill(PAGE_SEO.auctionItem.title, { item }),
    description: fill(PAGE_SEO.auctionItem.description, { item }),
    image: auction.gemstone?.media?.[0]?.url ?? auction.jewelry?.media?.[0]?.url,
  });
}

export default async function AuctionDetailPage({ params }: PageProps<"/auction/[id]">) {
  const visibility = await getPageVisibility(marketVisibilityKey("auction", await getMarket()));
  if (visibility === "HIDDEN") notFound();
  const [t, tCrumb, locale] = await Promise.all([getTranslations("auctions"), getTranslations("breadcrumb"), getLocale()]);

  if (visibility === "COMING_SOON") {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center px-5 text-center">
        <Gavel size={40} strokeWidth={1} className="text-gold-deep" />
        <p className="mt-4 text-xs uppercase tracking-[0.35em] text-charcoal/65">{t("comingSoon")}</p>
        <h1 className="mt-3 font-serif text-4xl text-charcoal">{t("title")}</h1>
        <Link href="/" className="mt-8 text-sm text-charcoal/60 underline underline-offset-4 hover:text-charcoal">
          {t("back")}
        </Link>
      </div>
    );
  }

  const { id } = await params;
  const [auction, session] = await Promise.all([loadAuction(id), auth()]);
  // A Draft or Cancelled auction never appears in a listing, but the id
  // is still guessable — treat it the same as not existing rather than
  // leaking an admin's unpublished draft.
  if (!auction || auction.status === "DRAFT" || auction.status === "CANCELLED") notFound();

  const state = getAuctionDisplayState(auction);
  const label = auctionItemLabel(auction);
  const media = auction.gemstone?.media ?? auction.jewelry?.media ?? [];
  const top = highestBid(auction.bids);
  const catalogHref = auction.gemstone ? `/gems/${auction.gemstone.slug}` : auction.jewelry ? `/jewelry/${auction.jewelry.slug}` : null;

  return (
    <div className="mx-auto max-w-6xl px-5 pb-12 pt-10 sm:px-8">
      <Breadcrumbs items={[{ label: tCrumb("home"), href: "/" }, { label: tCrumb("auctions"), href: "/auction" }, { label }]} />
      <div className="grid gap-12 lg:grid-cols-2">
        <Reveal y={16}>
          <MediaGallery media={media} fallbackLabel={label} />
        </Reveal>

        <Reveal delay={0.1} y={16}>
          <span className="inline-block rounded-full bg-charcoal/5 px-3 py-1 text-xs uppercase tracking-wide text-charcoal/60">
            {t(`state.${state}`)}
          </span>
          <h1 className="mt-3 font-serif text-3xl text-charcoal sm:text-4xl">{label}</h1>
          {catalogHref && (
            <Link href={catalogHref} className="mt-1 inline-block text-sm text-gold-deep underline">
              {t("viewDetails")}
            </Link>
          )}

          <div className="mt-6 flex items-center gap-8 border-y border-border-subtle py-5">
            <div>
              <p className="text-xs uppercase tracking-wide text-charcoal/65">{top != null ? t("currentBid") : t("startingPrice")}</p>
              <p className="mt-1 font-serif text-2xl text-gold-deep">{formatPrice(top ?? auction.startingPrice)}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-charcoal/65">{t("bids", { count: auction.bids.length })}</p>
              <p className="mt-1 text-sm text-charcoal/70">
                {state === "SCHEDULED" ? t("startsOn", { date: auction.startsAt.toLocaleString(locale) }) : t("endsOn", { date: auction.endsAt.toLocaleString(locale) })}
              </p>
            </div>
          </div>

          <div className="mt-6">
            {state === "OPEN" ? (
              <BidForm auctionId={auction.id} minimumBid={minimumNextBid(auction, auction.bids)} isSignedIn={!!session?.user} />
            ) : state === "SCHEDULED" ? (
              <div>
                <p className="text-xs uppercase tracking-wide text-charcoal/65">{t("opensIn")}</p>
                <div className="mt-1">
                  <AuctionCountdown targetDate={auction.startsAt.toISOString()} />
                </div>
              </div>
            ) : (
              <p className="text-sm text-charcoal/60">
                {(state === "RESERVE_NOT_MET" || state === "AWAITING_CONFIRMATION") && t("closed")}
                {state === "WON" && t("sold")}
              </p>
            )}
          </div>
        </Reveal>
      </div>
    </div>
  );
}
