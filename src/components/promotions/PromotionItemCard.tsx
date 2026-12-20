"use client";

import Link from "@/components/ui/MarketLink";
import Image from "next/image";
import { Gem } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { PromotionBadge } from "@/components/catalog/CardPrice";
import { useCurrency } from "@/components/providers/MarketProvider";
import { useTranslations } from "next-intl";
import { savingsOf } from "@/lib/promotion-sale";

interface PromotionItemCardProps {
  name: string;
  href: string;
  imageUrl?: string | null;
  promoPrice: number;
  // Only shown struck through when the underlying item has opted into
  // public pricing (showPrice) and its regular price is actually higher
  // than the promo one — otherwise there's nothing honest to compare
  // against, same "price display is opt-in per item" rule the rest of
  // the catalog follows.
  regularPrice: number | null;
}

export function PromotionItemCard({ name, href, imageUrl, promoPrice, regularPrice }: PromotionItemCardProps) {
  const currency = useCurrency();
  const t = useTranslations("sale");
  const savings = savingsOf(regularPrice, promoPrice);
  return (
    <Link
      href={href}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface transition-all duration-300 hover:-translate-y-0.5 hover:border-gold/40 hover:shadow-xl"
    >
      <div className="relative aspect-square bg-ivory-soft">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={name}
            fill
            className="object-cover transition-transform duration-300 group-hover:scale-105"
            sizes="(min-width: 1024px) 25vw, 50vw"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-charcoal/25">
            <Gem size={48} strokeWidth={1} />
          </div>
        )}
        {savings ? (
          <span className="absolute left-3 top-3 rounded-full bg-gold px-2.5 py-1 text-xs font-semibold text-night shadow-sm">−{savings.percent}%</span>
        ) : (
          <PromotionBadge className="absolute left-3 top-3" />
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="line-clamp-2 min-h-[2.5em] font-serif text-base leading-snug text-charcoal sm:text-lg">{name}</p>
        <div className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-3">
          <p className="font-serif text-lg text-gold-deep">{formatPrice(promoPrice, currency)}</p>
          {savings && <p className="text-sm text-charcoal/65 line-through">{formatPrice(regularPrice!, currency)}</p>}
        </div>
        {savings && (
          <p className="mt-1 text-xs font-medium text-gold-deep">
            {t("savePercent", { amount: formatPrice(savings.amount, currency), percent: savings.percent })}
          </p>
        )}
      </div>
    </Link>
  );
}
