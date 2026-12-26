import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export function Panel({ title, hint, action, className, children }: { title: string; hint?: string; action?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("min-w-0 rounded-xl border border-border-subtle bg-surface p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-serif text-xl text-charcoal">{title}</h2>
          {hint && <p className="mt-0.5 max-w-prose text-xs text-charcoal/65">{hint}</p>}
        </div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, loss = false }: { label: string; value: string; hint?: string; loss?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl border border-border-subtle bg-surface p-4">
      <p className="text-xs uppercase tracking-wide text-charcoal/65">{label}</p>
      <p className={cn("mt-1 font-serif text-2xl [overflow-wrap:anywhere]", loss ? "text-red-700" : "text-charcoal")}>{value}</p>
      {hint && <p className="mt-1 text-xs text-charcoal/65">{hint}</p>}
    </div>
  );
}

/** How much of a lot's cost its sales have brought back. */
export function CostRecovered({ cost, earned }: { cost: number; earned: number }) {
  const t = useTranslations("admin.ledger.common");
  // Nothing was paid for it, so there's nothing to recover.
  if (cost <= 0) return <span className="text-xs text-charcoal/65">{t("noCost")}</span>;
  const percent = Math.round((earned / cost) * 100);
  return (
    <span className="inline-flex items-center gap-2 text-xs text-charcoal/75">
      <span aria-hidden className="h-2 w-24 overflow-hidden rounded-full bg-charcoal/10">
        <span className="block h-full rounded-full bg-gold" style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
      </span>
      {percent}%
    </span>
  );
}
