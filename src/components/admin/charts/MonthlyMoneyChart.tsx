import Link from "next/link";
import { useTranslations } from "next-intl";
import { ledgerMoney, todayInColombo } from "@/lib/trade-shared";

// Money in vs money out per month. Colours checked for colour-blind
// separation and contrast on the admin's (always light) surface.
const IN = "#3b62b8";
const OUT = "#b07d25";

/** The ledger for one calendar month ("2026-12"): its sales, expenses and
 * where the money came from and went. This month runs to today, as the
 * "This month" choice on the ledger does. */
export function monthHref(month: string, today: string): string {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return `/admin/ledger?${new URLSearchParams({ from: `${month}-01`, to: last > today && today >= `${month}-01` ? today : last })}`;
}

/** Paired columns per month on one axis. Hovering or focusing a month shows
 * its figures, and clicking it opens that month's ledger; the page's monthly
 * table carries the same numbers as text. */
export function MonthlyMoneyChart({ months, currency }: { months: { month: string; label: string; moneyIn: number; moneyOut: number; net: number }[]; currency: string }) {
  const t = useTranslations("admin.ledger.chart");
  const max = Math.max(0, ...months.flatMap((m) => [m.moneyIn, m.moneyOut]));
  const today = todayInColombo();
  const height = (value: number) => `${max > 0 ? (value / max) * 100 : 0}%`;
  return (
    <figure>
      <figcaption className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-charcoal/70">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: IN }} /> {t("moneyIn")}</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: OUT }} /> {t("moneyOut")}</span>
        <span className="ml-auto">{t("top", { value: ledgerMoney(max, currency) })}</span>
      </figcaption>
      <div className="mt-4 flex h-44 border-b border-t border-border-subtle">
        {months.map((m, i) => (
          <Link
            key={m.month}
            href={monthHref(m.month, today)}
            aria-label={t("aria", { month: m.label, in: ledgerMoney(m.moneyIn, currency), out: ledgerMoney(m.moneyOut, currency), net: ledgerMoney(m.net, currency) })}
            className="group relative flex min-w-0 flex-1 cursor-pointer items-end justify-center gap-0.5 outline-none hover:bg-charcoal/5 focus-visible:bg-charcoal/5 focus-visible:ring-2 focus-visible:ring-gold-deep/60"
          >
            <span className="w-2/5 max-w-6 rounded-t" style={{ height: height(m.moneyIn), background: IN }} />
            <span className="w-2/5 max-w-6 rounded-t" style={{ height: height(m.moneyOut), background: OUT }} />
            <span
              className={`pointer-events-none absolute top-1 z-10 hidden whitespace-nowrap rounded-md border border-border-subtle bg-surface px-3 py-2 text-xs text-charcoal shadow-md group-hover:block group-focus-visible:block ${i < months.length / 2 ? "left-1" : "right-1"}`}
            >
              <span className="block font-medium">{m.label}</span>
              <span className="block">{t("in", { value: ledgerMoney(m.moneyIn, currency) })}</span>
              <span className="block">{t("out", { value: ledgerMoney(m.moneyOut, currency) })}</span>
              <span className="block">{t("net", { value: ledgerMoney(m.net, currency) })}</span>
              <span className="mt-1 block text-gold-deep">{t("open")}</span>
            </span>
          </Link>
        ))}
      </div>
      <div className="mt-1.5 flex text-center text-[11px] text-charcoal/65">
        {months.map((m, i) => (
          // Past a year of months, every label would collide.
          <span key={m.month} className="min-w-0 flex-1 truncate">{months.length <= 12 || i % Math.ceil(months.length / 12) === 0 ? m.label : ""}</span>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-charcoal/55">{t("clickHint")}</p>
    </figure>
  );
}
