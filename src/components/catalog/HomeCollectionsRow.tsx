import Image from "next/image";
import { ArrowRight } from "lucide-react";
import Link from "@/components/ui/MarketLink";
import { CardSlider } from "@/components/ui/CardSlider";
import type { HomeCollectionTile } from "@/lib/home-collections";

/** The home page's "Shop by collection" row: one tall photo tile per collection. */
export function HomeCollectionsRow({ collections, piecesLabel }: { collections: HomeCollectionTile[]; piecesLabel: (count: number) => string }) {
  return (
    <CardSlider>
      {collections.map((c) => (
        <Link
          key={c.key}
          href={c.href}
          className="group relative block aspect-[4/5] w-[70%] shrink-0 snap-start overflow-hidden rounded-2xl border border-border-subtle bg-night sm:w-[calc(50%-12px)] lg:w-[calc(33.333%-16px)] xl:w-[calc(25%-18px)]"
        >
          {c.image && (
            <Image
              src={c.image}
              alt=""
              fill
              sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 70vw"
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
            />
          )}
          <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
          <span className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-6">
            <span className="block font-serif text-2xl leading-tight sm:text-3xl">
              {c.emoji && <span aria-hidden className="mr-2">{c.emoji}</span>}
              {c.label}
            </span>
            {c.blurb && <span className="mt-2 line-clamp-2 block text-sm text-white/80">{c.blurb}</span>}
            <span className="mt-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-white/90">
              {piecesLabel(c.count)} <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
            </span>
          </span>
        </Link>
      ))}
    </CardSlider>
  );
}
