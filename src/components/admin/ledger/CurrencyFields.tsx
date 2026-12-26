"use client";

import { useTranslations } from "next-intl";
import { FieldHint, Input, Label, Select } from "@/components/ui/Field";
import { FOREIGN_CURRENCIES, ledgerMoney, resolveMoney } from "@/lib/trade-shared";

export interface PaidIn {
  currency: string;
  rate: string;
}

/** What `amount`, as typed, comes to in rupees. */
export const inRupees = (amount: string, paid: PaidIn) => resolveMoney({ amount: Number(amount) || 0, currency: paid.currency, exchangeRate: Number(paid.rate) || null }).amount;

/** The currency something was paid in and, when foreign, that day's rate.
 * Two cells of the form's grid. */
export function CurrencyFields({ id, amount, value, onChange, latestRates, hint }: {
  id: string;
  amount: string;
  value: PaidIn;
  onChange: (value: PaidIn) => void;
  /** Rupees for one unit of each currency, offered as a suggestion. */
  latestRates: Record<string, number>;
  /** What else on the form is in rupees. */
  hint: string;
}) {
  const t = useTranslations("admin.ledger.currency");
  const { currency, rate } = value;
  const latest = latestRates[currency];
  return (
    <>
      <div>
        <Label htmlFor={`${id}-currency`}>{t("currency")}</Label>
        <Select id={`${id}-currency`} value={currency} onChange={(e) => onChange({ currency: e.target.value, rate: "" })}>
          <option value="LKR">{t("rupees")}</option>
          {FOREIGN_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
      </div>
      {currency !== "LKR" && (
        <div className="sm:col-span-2">
          <Label htmlFor={`${id}-rate`}>{t("rate", { currency })}</Label>
          <Input id={`${id}-rate`} type="number" min="0" step="any" required value={rate} onChange={(e) => onChange({ currency, rate: e.target.value })} />
          {latest && <button type="button" onClick={() => onChange({ currency, rate: String(latest) })} className="mt-1.5 text-xs text-gold-deep underline">{t("useLatest", { rate: latest })}</button>}
          <FieldHint>{`${Number(rate) > 0 ? `${t("comesTo", { amount: ledgerMoney(inRupees(amount, value), "LKR") })} ` : ""}${hint}`}</FieldHint>
        </div>
      )}
    </>
  );
}
