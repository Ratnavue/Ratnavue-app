"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { addPaymentAction, deletePaymentAction, setPayInPartsAction, type DealKind } from "@/actions/trade-payments";
import { AttachedFile, FileInput, useFileSave } from "@/components/admin/ledger/Files";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { PAYMENT_METHOD_KEYS, dealMoney } from "@/lib/payments-shared";

export function MethodSelect({ id, value, onChange }: { id: string; value: string; onChange: (method: string) => void }) {
  const t = useTranslations("admin.ledger.common.method");
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {PAYMENT_METHOD_KEYS.map((k) => <option key={k} value={k}>{t(k)}</option>)}
    </Select>
  );
}

// ---------- On a new sale or lot ----------

export const PAID_IN_FULL = { payInParts: false, paidNow: "", method: "cash", dueOn: "" };
export type FirstPaymentValue = typeof PAID_IN_FULL;
export const firstPaymentInput = (v: FirstPaymentValue) => ({ ...v, paidNow: v.paidNow || 0 });

/** How it was paid: in full, or some now and the rest later. Cells of the
 * form's grid. `currency` is what the deal was agreed in. */
export function FirstPaymentFields({ id, label, value, onChange, currency }: { id: string; label: string; value: FirstPaymentValue; onChange: (value: FirstPaymentValue) => void; currency: string }) {
  const t = useTranslations("admin.ledger.payments");
  const set = (patch: Partial<FirstPaymentValue>) => onChange({ ...value, ...patch });
  return (
    <>
      <div className="sm:col-span-2">
        <Label htmlFor={`${id}-paid`}>{label}</Label>
        <Select id={`${id}-paid`} value={value.payInParts ? "parts" : "full"} onChange={(e) => set({ payInParts: e.target.value === "parts" })}>
          <option value="full">{t("paidInFull")}</option>
          <option value="parts">{t("notFullyPaid")}</option>
        </Select>
      </div>
      {value.payInParts && (
        <>
          <div>
            <Label htmlFor={`${id}-now`}>{t("paidNow", { currency })}</Label>
            <Input id={`${id}-now`} type="number" min="0" step="0.01" value={value.paidNow} onChange={(e) => set({ paidNow: e.target.value })} placeholder="0" />
          </div>
          <div>
            <Label htmlFor={`${id}-method`}>{t("paidBy")}</Label>
            <MethodSelect id={`${id}-method`} value={value.method} onChange={(method) => set({ method })} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor={`${id}-due`}>{t("restDue")}</Label>
            <Input id={`${id}-due`} type="date" value={value.dueOn} onChange={(e) => set({ dueOn: e.target.value })} />
          </div>
        </>
      )}
    </>
  );
}

// ---------- Afterwards ----------

export interface DealForPayment {
  kind: DealKind;
  id: string;
  /** Negative: to be given back. */
  owed: number;
  currency: string;
}


/** Opens the payment form, filled in with everything that's still owed. */
export function PaymentDialog({ deal, today, title, buttonLabel, variant = "gold" }: { deal: DealForPayment; today: string; title?: string; buttonLabel?: string; variant?: "gold" | "outline" }) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState("cash");
  const { setFile, progress, saveWithFile } = useFileSave();
  const { run, error, pending } = useLedgerAction();
  const t = useTranslations("admin.ledger.payments");
  const tCommon = useTranslations("admin.common");
  const paymentWords = deal.owed < 0 ? t("recordGivenBack") : t("recordPayment");
  const owed = Math.abs(deal.owed);
  return (
    <>
      <Button type="button" size="sm" variant={variant} onClick={() => { setFile(null); setOpen(true); }}>{buttonLabel ?? paymentWords}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={title ?? paymentWords}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => saveWithFile((file) => addPaymentAction(deal.kind, deal.id, { ...v, method, file })), () => setOpen(false));
          }}
        >
          <div>
            <Label htmlFor="pay-amount">{t("amount", { currency: deal.currency })}</Label>
            <Input id="pay-amount" name="amount" type="number" inputMode="decimal" min="0.01" max={owed} step="0.01" required defaultValue={owed} />
            <FieldHint>{deal.owed < 0 ? t("toGiveBackHint", { amount: dealMoney(owed, deal.currency) }) : t("stillOwedHint", { amount: dealMoney(owed, deal.currency) })}</FieldHint>
          </div>
          <div>
            <Label htmlFor="pay-date">{t("date")}</Label>
            <Input id="pay-date" name="paidOn" type="date" required defaultValue={today} />
          </div>
          <div>
            <Label htmlFor="pay-method">{t("paidBy")}</Label>
            <MethodSelect id="pay-method" value={method} onChange={setMethod} />
          </div>
          <div>
            <Label htmlFor="pay-reference">{t("reference")}</Label>
            <Input id="pay-reference" name="reference" maxLength={200} placeholder={t("referencePlaceholder")} />
          </div>
          <div className="sm:col-span-2"><FileInput id="pay-file" label={t("slip")} onChange={setFile} /></div>
          <div className="sm:col-span-2">
            <Label htmlFor="pay-note">{t("note")}</Label>
            <Input id="pay-note" name="note" maxLength={500} />
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{progress ?? (pending ? tCommon("saving") : tCommon("save"))}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Marks a deal as not fully paid, or changes when the rest is due. */
export function PayLaterDialog({ kind, id, dueOn, payInParts, canUndo }: { kind: DealKind; id: string; dueOn: string | null; payInParts: boolean; canUndo: boolean }) {
  const [open, setOpen] = useState(false);
  const { run, error, pending } = useLedgerAction();
  const t = useTranslations("admin.ledger.payments");
  const tCommon = useTranslations("admin.common");
  return (
    <>
      <button type="button" className="text-xs text-gold-deep underline" onClick={() => setOpen(true)}>{payInParts ? t("changeDue") : t("notFullyPaidQ")}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={payInParts ? t("dueDate") : t("notFullyPaid")}>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => setPayInPartsAction(kind, id, { payInParts: true, dueOn: v.dueOn }), () => setOpen(false));
          }}
        >
          {!payInParts && <p className="text-sm text-charcoal/75">{t("payLaterIntro")}</p>}
          <div>
            <Label htmlFor="due-on">{t("dueBy")}</Label>
            <Input id="due-on" name="dueOn" type="date" defaultValue={dueOn ?? ""} />
          </div>
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex flex-wrap justify-end gap-2">
            {payInParts && canUndo && <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => setPayInPartsAction(kind, id, { payInParts: false, dueOn: null }), () => setOpen(false))}>{t("wasPaidInFull")}</Button>}
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? tCommon("saving") : tCommon("save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export interface PaymentRow {
  id: string;
  amount: string;
  /** Date, method, reference, note. */
  details: string;
  hasFile: boolean;
}

export function PaymentList({ payments }: { payments: PaymentRow[] }) {
  const t = useTranslations("admin.ledger.payments");
  if (payments.length === 0) return <p className="text-sm text-charcoal/65">{t("none")}</p>;
  return (
    <ul className="divide-y divide-border-subtle">
      {payments.map((p) => (
        <li key={p.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm">
          <span className="tabular-nums text-charcoal">{p.amount}</span>
          <span className="min-w-0 flex-1 basis-32 text-xs text-charcoal/65">{p.details}</span>
          <AttachedFile kind="payment" id={p.id} hasFile={p.hasFile} />
          <DeleteButton action={() => deletePaymentAction(p.id)} message={t("deleteConfirm", { amount: p.amount })} />
        </li>
      ))}
    </ul>
  );
}
