"use client";

import { useState } from "react";
import { setOrderExchangeRateAction } from "@/actions/trade";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/Field";
import { useLedgerAction } from "@/components/admin/ledger/shared";
import { ledgerMoney } from "@/lib/trade-shared";

/** That day's dollar rate on a store order, so the ledger counts it in rupees. */
export function OrderExchangeRate({ orderId, total, initial, latest }: { orderId: string; total: number; initial: number | null; latest: number | null }) {
  const [rate, setRate] = useState(String(initial ?? ""));
  const { run, error, pending } = useLedgerAction();
  return (
    <form
      className="mt-4 border-t border-border-subtle pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => setOrderExchangeRateAction(orderId, rate));
      }}
    >
      <Label htmlFor="order-rate">Exchange rate that day (rupees for $1)</Label>
      <div className="flex gap-2">
        <Input id="order-rate" type="number" min="0" step="any" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Not set" />
        <Button type="submit" size="sm" variant="outline" disabled={pending}>{pending ? "Saving..." : "Save"}</Button>
      </div>
      {latest && !rate && (
        <button type="button" onClick={() => setRate(String(Math.round(latest * 100) / 100))} className="mt-1.5 text-xs text-gold-deep underline">{`Use the latest rate, ${Math.round(latest * 100) / 100}`}</button>
      )}
      <FieldHint>{Number(rate) > 0 ? `The order comes to ${ledgerMoney(total * Number(rate), "LKR")}.` : "Internal only. The ledger counts this order in dollars until you add it."}</FieldHint>
      <FieldError>{error ?? undefined}</FieldError>
    </form>
  );
}
