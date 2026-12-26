import Link from "next/link";
import { useTranslations } from "next-intl";
import { PaymentDialog, type DealForPayment } from "@/components/admin/ledger/Payments";
import { formatPhone } from "@/lib/phone";
import { dealMoney, dueKey, dueStatus, moneyByCurrency } from "@/lib/payments-shared";

export interface OwedRow {
  deal: DealForPayment;
  href: string;
  title: string;
  details: string;
  dueOn: Date | null;
  who: { name: string; phone: string | null; href: string } | null;
}

/** Unpaid deals grouped by person, the most overdue first. */
export function OwedList({ rows, today, empty, payLabel }: { rows: OwedRow[]; today: string; empty: string; payLabel: string }) {
  const t = useTranslations("admin.ledger.common");
  if (rows.length === 0) return <p className="text-sm text-charcoal/65">{empty}</p>;
  const groups = new Map<string, OwedRow[]>();
  const when = (r: OwedRow) => r.dueOn?.getTime() ?? Infinity;
  for (const row of [...rows].sort((a, b) => (when(a) < when(b) ? -1 : when(a) > when(b) ? 1 : 0))) groups.set(row.who?.href ?? "", [...(groups.get(row.who?.href ?? "") ?? []), row]);
  return (
    <ul className="space-y-5">
      {[...groups].map(([key, deals]) => {
        const who = deals[0].who;
        return (
          <li key={key}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border-subtle pb-1.5">
              <p className="text-charcoal">
                {who ? <Link href={who.href} className="font-medium hover:text-gold-deep">{who.name}</Link> : <span className="font-medium">{t("noName")}</span>}
                {who?.phone && <a href={`tel:${who.phone.replace(/[^\d+]/g, "")}`} className="ml-3 text-xs text-gold-deep underline">{formatPhone(who.phone)}</a>}
              </p>
              <p className="font-serif text-lg text-charcoal">{moneyByCurrency(deals.map((d) => ({ amount: Math.abs(d.deal.owed), currency: d.deal.currency })))}</p>
            </div>
            <ul className="divide-y divide-border-subtle">
              {deals.map((d) => {
                const due = dueStatus(d.dueOn, today);
                return (
                  <li key={d.deal.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-sm">
                    <Link href={d.href} className="min-w-0 flex-1 basis-40 text-charcoal hover:text-gold-deep [overflow-wrap:anywhere]">{d.title}<span className="block text-xs text-charcoal/65">{d.details}</span></Link>
                    {due && <span className={due.late ? "text-xs text-red-700" : "text-xs text-charcoal/65"}>{t(`due.${dueKey(due).key}`, { count: dueKey(due).count })}</span>}
                    <span className="tabular-nums text-charcoal">{dealMoney(Math.abs(d.deal.owed), d.deal.currency)}</span>
                    <PaymentDialog key={d.deal.owed} variant="outline" buttonLabel={payLabel} title={d.title} deal={d.deal} today={today} />
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
