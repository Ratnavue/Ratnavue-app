import type { ReactNode } from "react";
import { SaleCountdown } from "@/components/promotions/SaleCountdown";
import { cn } from "@/lib/utils";
import type { SaleSettings } from "@/lib/promotion-sale";

/** The one-line offer for a sale: "20% off everything", or, for hand-picked
 * or reference prices, a general "special prices" line. t is a translator
 * scoped to the "sale" messages. */
export function saleOfferLabel(sale: Pick<SaleSettings, "scope" | "priceSource" | "percentOff">, t: (key: string, values?: Record<string, number>) => string): string {
  if (sale.scope === "none" || sale.priceSource !== "percent") return t("offerSpecial");
  return t(sale.scope === "all" ? "offerPercentAll" : "offerPercentSome", { percent: sale.percentOff });
}

/** The offer and countdown on a card of the site's own surface, drawn in the
 * store accent, so it reads the same over a dark or light seasonal hero.
 * Shared by /promotions and /promotions/collection. */
export function SaleOfferCard({ offer, endsAt, children, className }: { offer: string; endsAt: Date | null; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("mx-auto w-full max-w-md rounded-3xl border border-gold/25 bg-surface/95 p-6 text-center shadow-[0_24px_60px_-28px_rgba(0,0,0,0.5)] backdrop-blur", className)}>
      <p className="inline-flex rounded-full bg-gold/10 px-4 py-1.5 text-sm font-medium text-gold-deep ring-1 ring-gold/20">{offer}</p>
      {endsAt && <SaleCountdown endsAt={endsAt.toISOString()} variant="tiles" className="mt-5" />}
      {children}
    </div>
  );
}
