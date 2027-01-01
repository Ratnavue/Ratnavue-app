"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { payPromoterNowAction } from "@/actions/sales-referrals";
import { useAdminAction } from "@/lib/hooks/useAdminAction";
import { Input, Label } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";

export interface PayoutBalanceRow {
  promoterId: string;
  name: string;
  currency: string;
  /** Past its 30-day hold and not on a request: can be paid now. */
  ready: number;
  onHold: number;
  /** The earliest date something on hold becomes ready. */
  nextReadyAt: string | null;
  requested: number;
  paid: number;
}

const money = (currency: string, amount: number) => `${currency} ${amount.toFixed(2)}`;

/** Each promoter's balance per currency, with "Pay now" for what's ready
 * (lib/sales-referrals.ts payPromoterNow). */
export function PromoterPayoutBalances({ rows }: { rows: PayoutBalanceRow[] }) {
  const t = useTranslations("admin.salesReferrals.payouts.balances");
  const locale = useLocale();
  const [paying, setPaying] = useState<string | null>(null);

  if (rows.length === 0) return <p className="mt-2 text-sm text-charcoal/55">{t("none")}</p>;

  return (
    <ul className="mt-3 divide-y divide-border-subtle">
      {rows.map((r) => {
        const key = `${r.promoterId}:${r.currency}`;
        return (
          <li key={key} className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/admin/sales-referrals/${r.promoterId}`} className="text-sm font-medium text-charcoal underline hover:text-gold-deep">
                  {r.name}
                </Link>
                <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-charcoal/65">
                  <span>{t("ready", { amount: money(r.currency, r.ready) })}</span>
                  <span>
                    {t("onHold", { amount: money(r.currency, r.onHold) })}
                    {r.onHold > 0 && r.nextReadyAt && ` · ${t("nextOn", { date: new Date(r.nextReadyAt).toLocaleDateString(locale) })}`}
                  </span>
                  {r.requested > 0 && <span className="font-medium text-gold-deep">{t("requested", { amount: money(r.currency, r.requested) })}</span>}
                  <span>{t("paid", { amount: money(r.currency, r.paid) })}</span>
                </p>
              </div>
              {r.ready > 0 && paying !== key && (
                <Button type="button" size="sm" variant="gold" onClick={() => setPaying(key)}>
                  {t("payNow", { amount: money(r.currency, r.ready) })}
                </Button>
              )}
            </div>
            {paying === key && <PayNowForm row={r} onDone={() => setPaying(null)} />}
          </li>
        );
      })}
    </ul>
  );
}

function PayNowForm({ row, onDone }: { row: PayoutBalanceRow; onDone: () => void }) {
  const t = useTranslations("admin.salesReferrals.payouts.balances");
  const router = useRouter();
  const { pending, error, run } = useAdminAction();
  const id = `${row.promoterId}-${row.currency}`;

  return (
    <form
      className="mt-3 grid gap-3 rounded-lg border border-border-subtle p-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        run(() => payPromoterNowAction(row.promoterId, row.currency, formData), () => {
          onDone();
          router.refresh();
        }, t("recorded"));
      }}
    >
      <p className="text-sm text-charcoal sm:col-span-2">{t("payTitle", { amount: money(row.currency, row.ready), name: row.name })}</p>
      <div>
        <Label htmlFor={`pay-ref-${id}`}>{t("reference")}</Label>
        <Input id={`pay-ref-${id}`} name="paymentReference" placeholder={t("referencePlaceholder")} />
      </div>
      <div>
        <Label htmlFor={`pay-note-${id}`}>{t("note")}</Label>
        <Input id={`pay-note-${id}`} name="adminNotes" />
      </div>
      <p className="text-xs text-charcoal/55 sm:col-span-2">{t("emailNote")}</p>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" variant="gold" disabled={pending}>
          {pending ? t("recording") : t("confirm")}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onDone}>
          {t("cancel")}
        </Button>
      </div>
      {error && <p className="text-xs text-red-700 sm:col-span-2">{error}</p>}
    </form>
  );
}
