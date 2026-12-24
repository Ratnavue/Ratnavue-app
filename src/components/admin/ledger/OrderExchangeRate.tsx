"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { setOrderExchangeRateAction } from "@/actions/trade";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/Field";
import { useLedgerAction } from "@/components/admin/ledger/shared";
import { ledgerMoney } from "@/lib/trade-shared";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

/** That day's dollar rate on a store order, so the ledger counts it in rupees. */
export function OrderExchangeRate({ orderId, total, initial, latest }: { orderId: string; total: number; initial: number | null; latest: number | null }) {
  const t = useTranslations("admin.orders.rate");
  const common = useTranslations("admin.common");
  const message = useAdminMessage();
  const [rate, setRate] = useState(String(initial ?? ""));
  const { run, error, pending } = useLedgerAction({ saved: common("saved"), failed: common("failed") });
  const latestRounded = latest ? Math.round(latest * 100) / 100 : null;
  return (
    <form
      className="mt-4 border-t border-border-subtle pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => setOrderExchangeRateAction(orderId, rate));
      }}
    >
      <Label htmlFor="order-rate">{t("label")}</Label>
      <div className="flex gap-2">
        <Input id="order-rate" type="number" min="0" step="any" value={rate} onChange={(e) => setRate(e.target.value)} placeholder={t("notSet")} />
        <Button type="submit" size="sm" variant="outline" disabled={pending}>{pending ? common("saving") : common("save")}</Button>
      </div>
      {latestRounded && !rate && (
        <button type="button" onClick={() => setRate(String(latestRounded))} className="mt-1.5 text-xs text-gold-deep underline">{t("useLatest", { rate: latestRounded })}</button>
      )}
      <FieldHint>{Number(rate) > 0 ? t("comesTo", { amount: ledgerMoney(total * Number(rate), "LKR") }) : t("internal")}</FieldHint>
      <FieldError>{error ? message(error) : undefined}</FieldError>
    </form>
  );
}
