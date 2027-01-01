"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { searchPromoterCandidates, createPromoter, togglePromoterActive, updatePromoterRate } from "@/actions/sales-referrals";
import { useAdminAction } from "@/lib/hooks/useAdminAction";
import { Input, Label } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { CopyLinkButton } from "@/components/account/CopyLinkButton";

type Candidate = { id: string; name: string | null; email: string; role: string };

export interface PromoterSummary {
  id: string;
  name: string | null;
  email: string;
  active: boolean;
  link: string;
  salesCount: number;
  /** Visits to their link: the last 30 days, and since counting began (lib/referral-visits.ts). */
  visits: { recent: number; total: number };
  /** Their share of each sale's profit, in percent. */
  commissionRate: number;
  totals: { currency: string; earned: number; pending: number; requested: number; paid: number }[];
  /** Each list of items out with them now, oldest first. */
  itemsOut: { id: string; number: string; customerName: string; dueBack: string | null; overdue: boolean; items: string[]; /** Scheduled: the day it goes out. */ goesOutOn?: string | null }[];
}

export function SalesReferralManager({ promoters }: { promoters: PromoterSummary[] }) {
  const router = useRouter();
  const { pending, error, run } = useAdminAction();
  const t = useTranslations("admin.salesReferrals.manager");
  const tMemo = useTranslations("admin.salesReferrals.memo");
  const locale = useLocale();
  const tSidebar = useTranslations("admin.sidebar");
  const roleLabel = (role: string) => (role === "ADMIN" ? tSidebar("roleAdmin") : role === "STAFF" ? tSidebar("roleStaff") : role);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Candidate[] | null>(null);
  const [searching, setSearching] = useState(false);

  async function handleSearch() {
    setSearching(true);
    try {
      setResults(await searchPromoterCandidates(query));
    } finally {
      setSearching(false);
    }
  }

  function handleDesignate(candidate: Candidate) {
    run(
      () => createPromoter(candidate.id),
      () => {
        setQuery("");
        setResults(null);
        router.refresh();
      },
      t("designated", { name: candidate.name ?? candidate.email }),
    );
  }

  function handleToggle(promoter: PromoterSummary) {
    run(() => togglePromoterActive(promoter.id, !promoter.active), () => router.refresh());
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border-subtle bg-surface p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("designateHeading")}</p>
        <p className="mt-1 text-sm text-charcoal/60">
          {t("designateIntro")}
        </p>
        <div className="mt-3 flex gap-2">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchPlaceholder")} className="max-w-sm" />
          <Button type="button" variant="outline" size="sm" disabled={searching || query.trim().length < 2} onClick={handleSearch}>
            {searching ? t("searching") : t("search")}
          </Button>
        </div>
        {results && (
          <ul className="mt-3 divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {results.length === 0 && <li className="px-3 py-2 text-sm text-charcoal/55">{t("noMatches")}</li>}
            {results.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-sm text-charcoal">
                  {c.name ?? c.email} <span className="text-charcoal/50">({c.email}, {roleLabel(c.role)})</span>
                </span>
                <Button type="button" size="sm" variant="gold" disabled={pending} onClick={() => handleDesignate(c)}>
                  {t("makePromoter")}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
      </div>

      <div className="rounded-xl border border-border-subtle bg-surface p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("promoters")}</p>
        {promoters.length === 0 && <p className="mt-2 text-sm text-charcoal/55">{t("noPromoters")}</p>}
        <ul className="mt-3 space-y-4">
          {promoters.map((p) => (
            <li key={p.id} className="rounded-lg border border-border-subtle p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Link href={`/admin/sales-referrals/${p.id}`} className="text-sm font-medium text-charcoal underline hover:text-gold-deep">
                    {p.name ?? p.email}
                  </Link>
                  <p className="text-xs text-charcoal/55">
                    {p.email} · {t("salesCount", { count: p.salesCount })} · {t("visits", { recent: p.visits.recent, total: p.visits.total })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {p.itemsOut.some((m) => m.overdue) && (
                    <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                      {t("overdueLists", { count: p.itemsOut.filter((m) => m.overdue).length })}
                    </span>
                  )}
                  {!p.active && <span className="rounded-full bg-charcoal/5 px-2 py-0.5 text-[11px] text-charcoal/50">{t("inactive")}</span>}
                  <Button type="button" size="sm" variant={p.active ? "outline" : "gold"} disabled={pending} onClick={() => handleToggle(p)}>
                    {p.active ? t("deactivate") : t("reactivate")}
                  </Button>
                </div>
              </div>
              <PromoterRateEditor promoterId={p.id} rate={p.commissionRate} />
              <div className="mt-2"><CopyLinkButton value={p.link} /></div>
              {p.totals.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-4 text-xs text-charcoal/70">
                  {p.totals.map((tot) => (
                    <span key={tot.currency}>
                      {t("totals", { currency: tot.currency, earned: tot.earned.toFixed(2), pending: tot.pending.toFixed(2), requested: tot.requested.toFixed(2), paid: tot.paid.toFixed(2) })}
                    </span>
                  ))}
                </div>
              )}
              {p.itemsOut.length > 0 && (
                <div className="mt-3 rounded-md bg-ivory-soft px-3 py-2 text-xs text-charcoal/75">
                  <Link href={`/admin/sales-referrals/${p.id}#items-out`} className="font-medium text-charcoal underline hover:text-gold-deep">
                    {t("itemsOut", { count: p.itemsOut.reduce((n, m) => n + m.items.length, 0) })}
                  </Link>
                  <ul className="mt-1 space-y-0.5">
                    {p.itemsOut.map((m) => (
                      <li key={m.id}>
                        {m.number} · {m.customerName}: {m.items.join(", ")}
                        {m.goesOutOn && (
                          <span className="font-medium text-gold-deep">
                            {" · "}
                            {tMemo("scheduledFor", { date: new Date(`${m.goesOutOn}T00:00:00Z`).toLocaleDateString(locale, { timeZone: "UTC" }) })}
                          </span>
                        )}
                        {!m.goesOutOn && m.dueBack && (
                          <span className={m.overdue ? "font-medium text-red-700" : "text-charcoal/55"}>
                            {" · "}
                            {m.overdue ? tMemo("overdue", { date: new Date(m.dueBack).toLocaleDateString(locale) }) : tMemo("dueOn", { date: new Date(m.dueBack).toLocaleDateString(locale) })}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** A promoter's profit share: a percent field that saves on its own. It
 * applies to sales paid from now on; earlier commissions keep their rate. */
function PromoterRateEditor({ promoterId, rate }: { promoterId: string; rate: number }) {
  const t = useTranslations("admin.salesReferrals.manager");
  const router = useRouter();
  const { pending, error, run } = useAdminAction();
  const [value, setValue] = useState(String(rate));
  const parsed = Number(value);
  const changed = value.trim() !== "" && parsed !== rate;

  return (
    <div className="mt-3">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => updatePromoterRate(promoterId, parsed), () => router.refresh(), t("rateSaved"));
        }}
      >
        <div>
          <Label htmlFor={`rate-${promoterId}`}>{t("rate")}</Label>
          <div className="flex items-center gap-1">
            <Input id={`rate-${promoterId}`} type="number" min={0} max={100} step={0.5} value={value} onChange={(e) => setValue(e.target.value)} className="w-24" />
            <span className="text-sm text-charcoal/60">%</span>
          </div>
        </div>
        <Button type="submit" size="sm" variant="outline" disabled={pending || !changed}>
          {pending ? t("rateSaving") : t("rateSave")}
        </Button>
      </form>
      <p className="mt-1 text-xs text-charcoal/55">{t("rateHint")}</p>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
