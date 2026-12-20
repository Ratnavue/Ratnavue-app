"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Clock } from "lucide-react";
import { msToCountdownParts } from "@/components/auction/AuctionCountdown";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");

/** "Sale ends in 11d 04h 12m 09s" for the live seasonal sale (see
 * ActivePromotionMaps.endsAt). Ticks every second and refreshes the page
 * once the sale ends, so prices drop back to regular without a reload —
 * the server stops applying them at the same moment. */
export function SaleCountdown({
  endsAt,
  className,
  showIcon = true,
  variant = "inline",
}: {
  endsAt: string;
  className?: string;
  showIcon?: boolean;
  /** "tiles": days/hours/minutes/seconds in four soft boxes, in the store's accent. */
  variant?: "inline" | "tiles";
}) {
  const router = useRouter();
  const t = useTranslations("sale");
  const target = new Date(endsAt).getTime();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    // First tick async, not a setState in the effect body — same as AuctionCountdown.
    const firstTick = setTimeout(() => setNow(Date.now()), 0);
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(firstTick);
      clearInterval(interval);
    };
  }, []);

  const ended = now != null && now >= target;
  useEffect(() => {
    if (ended) router.refresh();
  }, [ended, router]);

  // The server can't know the visitor's clock: render nothing until the
  // first client tick, rather than risk a hydration mismatch.
  if (now == null) return null;

  if (ended) return <p className={cn("text-sm", className)}>{t("ended")}</p>;

  const { days, hours, minutes, seconds } = msToCountdownParts(target - now);

  if (variant === "tiles") {
    const tiles = [
      { value: days, label: t("unitDays") },
      { value: hours, label: t("unitHours") },
      { value: minutes, label: t("unitMinutes") },
      { value: seconds, label: t("unitSeconds") },
    ];
    return (
      <div className={className} role="timer" aria-live="off">
        <p className="text-[11px] uppercase tracking-[0.25em] text-charcoal/55">{t("endsIn")}</p>
        <div className="mt-2.5 grid grid-cols-4 gap-2">
          {tiles.map((tile) => (
            <div key={tile.label} className="rounded-2xl bg-gold/10 px-1 py-3 ring-1 ring-gold/20">
              <p className="font-serif text-2xl leading-none text-charcoal lining-nums tabular-nums sm:text-3xl">{pad(tile.value)}</p>
              <p className="mt-1.5 text-[10px] uppercase tracking-widest text-charcoal/55">{tile.label}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const time = days > 0
    ? t("countdown", { d: days, h: pad(hours), m: pad(minutes), s: pad(seconds) })
    : t("countdownNoDays", { h: pad(hours), m: pad(minutes), s: pad(seconds) });

  return (
    <p className={cn("inline-flex items-center gap-1.5 text-sm", className)} role="timer" aria-live="off">
      {showIcon && <Clock size={14} aria-hidden className="shrink-0" />}
      <span>{t("endsIn")}</span>
      <span className="font-medium tabular-nums">{time}</span>
    </p>
  );
}
