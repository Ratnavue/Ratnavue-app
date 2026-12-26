"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { addReturnAction, undoReturnAction } from "@/actions/trade-payments";
import { MethodSelect } from "@/components/admin/ledger/Payments";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { dealMoney } from "@/lib/payments-shared";
import { formatQuantity, type StockUnit } from "@/lib/stock-shared";

export interface ReturnableSale {
  id: string;
  currency: string;
  /** The price less earlier returns. */
  worth: number;
  owed: number;
  /** The goods' own cost not yet returned, in rupees; 0 for stones from a lot. */
  cost: number;
  stones: { itemId: string; name: string; unit: StockUnit; quantity: number }[];
}

/** Records goods coming back: what, how much comes off the price, and any
 * money handed back. Starts as a return of everything. */
export function ReturnDialog({ sale, today }: { sale: ReturnableSale; today: string }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(sale.worth));
  const [method, setMethod] = useState("cash");
  const [quantities, setQuantities] = useState<Record<string, string>>(Object.fromEntries(sale.stones.map((s) => [s.itemId, String(s.quantity)])));
  const { run, error, pending } = useLedgerAction();
  const t = useTranslations("admin.ledger.returns");
  const tCommon = useTranslations("admin.common");
  // It first comes off what they still owe; only the rest is money back.
  const back = Math.max(0, Math.round(((Number(amount) || 0) - sale.owed) * 100) / 100);

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>{t("record")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("record")}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            const stones = Object.entries(quantities).filter(([, q]) => Number(q) > 0).map(([itemId, quantity]) => ({ itemId, quantity }));
            run(() => addReturnAction(sale.id, { ...v, amount: amount || 0, cost: v.cost || 0, refund: v.refund || 0, method, stones }), () => setOpen(false));
          }}
        >
          {sale.stones.length > 0 && (
            <div className="space-y-3 sm:col-span-2">
              <p className="text-xs font-medium uppercase tracking-wide text-charcoal/70">{t("stonesBack")}</p>
              {sale.stones.map((s) => (
                <div key={s.itemId} className="grid grid-cols-[1fr_7rem] items-center gap-3">
                  <Label htmlFor={`back-${s.itemId}`} className="mb-0 normal-case">{t("sold", { name: s.name, quantity: formatQuantity(s.quantity, s.unit) })}</Label>
                  <Input id={`back-${s.itemId}`} type="number" min="0" max={s.quantity} step={s.unit === "CT" ? "any" : "1"} value={quantities[s.itemId] ?? ""} onChange={(e) => setQuantities({ ...quantities, [s.itemId]: e.target.value })} />
                </div>
              ))}
              <FieldHint>{t("stonesHint")}</FieldHint>
            </div>
          )}
          <div>
            <Label htmlFor="return-amount">{t("offPrice", { currency: sale.currency })}</Label>
            <Input id="return-amount" type="number" min="0" max={sale.worth} step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
            <FieldHint>{t("upTo", { amount: dealMoney(sale.worth, sale.currency) })}</FieldHint>
          </div>
          <div>
            <Label htmlFor="return-date">{t("date")}</Label>
            <Input id="return-date" name="returnedOn" type="date" required defaultValue={today} />
          </div>
          {sale.cost > 0 && (
            <div className="sm:col-span-2">
              <Label htmlFor="return-cost">{t("cost")}</Label>
              <Input id="return-cost" name="cost" type="number" min="0" max={sale.cost} step="0.01" defaultValue={sale.cost} />
              <FieldHint>{t("costHint")}</FieldHint>
            </div>
          )}
          {back > 0 && (
            <>
              <div>
                <Label htmlFor="return-refund">{t("refund", { currency: sale.currency })}</Label>
                <Input key={back} id="return-refund" name="refund" type="number" min="0" max={back} step="0.01" defaultValue={back} />
                <FieldHint>{t("refundHint")}</FieldHint>
              </div>
              <div>
                <Label htmlFor="return-method">{t("givenBackBy")}</Label>
                <MethodSelect id="return-method" value={method} onChange={setMethod} />
              </div>
            </>
          )}
          <div className="sm:col-span-2">
            <Label htmlFor="return-reason">{t("reason")}</Label>
            <Input id="return-reason" name="reason" maxLength={500} placeholder={t("reasonPlaceholder")} />
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? tCommon("saving") : t("save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function UndoReturn({ id, code }: { id: string; code: string }) {
  const t = useTranslations("admin.ledger.returns");
  return <DeleteButton action={() => undoReturnAction(id)} message={t("undoConfirm", { code })} label={t("remove")} />;
}
