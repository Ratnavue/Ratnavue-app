import { CheckCircle2, CircleAlert, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { ageLabel, type Freshness } from "@/lib/export-intel/rates";

/**
 * Where a duty/VAT figure came from: checked by staff (manual), fetched
 * (WITS, with its tariff year), or desk research not yet confirmed. Icon +
 * words, never colour alone.
 */
export function RateSource({ source, year, verifiedAt }: { source: string; year?: number | null; verifiedAt?: Date | null }) {
  if (source === "manual") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-800">
        <CheckCircle2 size={12} aria-hidden /> Checked {verifiedAt ? ageLabel(verifiedAt) : ""}
      </span>
    );
  }
  if (source === "WITS") {
    return <span className="text-[11px] text-charcoal/60">WITS{year ? ` ${year}` : ""}</span>;
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-amber-800">
      <CircleAlert size={12} aria-hidden /> Unverified
    </span>
  );
}

const FRESH_STYLE: Record<Freshness, string> = {
  fresh: "text-charcoal/60",
  aging: "text-amber-800",
  stale: "text-red-700",
};

/** "today" / "3 days ago", coloured and iconed once it's getting old for its kind. */
export function AsOf({ date, level, prefix = "" }: { date: Date | null | undefined; level: Freshness; prefix?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px]", FRESH_STYLE[level])}>
      {level !== "fresh" && <Clock size={11} aria-hidden />}
      {prefix}
      {ageLabel(date)}
      {level === "stale" && " · out of date"}
    </span>
  );
}
