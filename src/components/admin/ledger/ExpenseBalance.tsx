"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { oweExpenseAction } from "@/actions/trade-payments";
import { BalanceBadge } from "@/components/admin/ledger/BalanceBadge";
import { MethodSelect, PayLaterDialog, PaymentDialog, PaymentList } from "@/components/admin/ledger/Payments";
import { formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import type { ExpensePay } from "@/lib/expense-pay";
import { PAYMENT_METHODS, dealMoney, dueKey, dueStatus } from "@/lib/payments-shared";
import { ledgerDate, todayInColombo } from "@/lib/trade-shared";

/**
 * Under an expense in a list: nothing more when it was paid in full (but a
 * "Not fully paid?" link, for a bill paid in parts or on credit); otherwise
 * what's paid and what's still owed, when it's due, a button to record the
 * next payment, and the payments so far.
 */
export function ExpenseBalance({ id, pay, spentOn }: { id: string; pay: ExpensePay; spentOn: string }) {
  const t = useTranslations("admin.ledger.payments");
  const tc = useTranslations("admin.ledger.common");
  const locale = useLocale();
  const [showPayments, setShowPayments] = useState(false);
  const today = todayInColombo();
  const { balance } = pay;
  const money = (v: number) => dealMoney(v, balance.currency);

  if (!pay.payInParts) {
    if (!pay.canOwe) return null;
    return <OweExpenseDialog id={id} amount={balance.total} currency={balance.currency} spentOn={spentOn} />;
  }

  const due = balance.owed > 0 ? dueStatus(pay.dueOn ? new Date(`${pay.dueOn}T00:00:00Z`) : null, today) : null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-charcoal/75">
        <BalanceBadge state={balance.state} />
        <span>
          {t("paidOf", { paid: money(balance.paid), total: money(balance.total) })}
          {balance.owed > 0 && <strong className="font-medium text-charcoal">{t("stillOwed", { amount: money(balance.owed) })}</strong>}
        </span>
        {due && <span className={due.late ? "text-red-700" : ""}>{tc(`due.${dueKey(due).key}`, { count: dueKey(due).count })}</span>}
        {balance.owed > 0 && (
          <PaymentDialog key={balance.owed} deal={{ kind: "expense", id, owed: balance.owed, currency: balance.currency }} today={today} variant="outline" />
        )}
        {pay.payments.length > 0 && (
          <button type="button" className="text-gold-deep underline" aria-expanded={showPayments} onClick={() => setShowPayments((s) => !s)}>
            {showPayments ? t("hidePayments") : t("showPayments", { count: pay.payments.length })}
          </button>
        )}
        {balance.owed > 0 && <PayLaterDialog kind="expense" id={id} payInParts dueOn={pay.dueOn} canUndo={pay.payments.length === 0} />}
      </div>
      {showPayments && (
        <div className="rounded-lg border border-border-subtle bg-ivory-soft/60 px-3">
          <PaymentList
            payments={pay.payments.map((p) => ({
              id: p.id,
              amount: money(p.amount),
              details: [ledgerDate(new Date(`${p.paidOn}T00:00:00Z`), locale), tc(`method.${p.method in PAYMENT_METHODS ? p.method : "other"}`), p.reference, p.note].filter(Boolean).join(" · "),
              hasFile: p.hasFile,
            }))}
          />
        </div>
      )}
    </div>
  );
}

/** "Not fully paid?" on an expense saved as paid in full: how much was paid
 * so far (written down as its first payment), and when the rest is due. */
function OweExpenseDialog({ id, amount, currency, spentOn }: { id: string; amount: number; currency: string; spentOn: string }) {
  const t = useTranslations("admin.ledger.payments");
  const tCommon = useTranslations("admin.common");
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState("cash");
  const { run, error, pending } = useLedgerAction();
  return (
    <>
      <button type="button" className="text-xs text-gold-deep underline" onClick={() => setOpen(true)}>{t("notFullyPaidQ")}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("notFullyPaid")}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => oweExpenseAction(id, { ...v, method }), () => setOpen(false));
          }}
        >
          <p className="text-sm text-charcoal/75 sm:col-span-2">{t("oweIntro", { amount: dealMoney(amount, currency) })}</p>
          <div>
            <Label htmlFor={`owe-paid-${id}`}>{t("paidSoFar", { currency })}</Label>
            <Input id={`owe-paid-${id}`} name="paidSoFar" type="number" inputMode="decimal" min="0" max={amount} step="0.01" defaultValue="0" />
            <FieldHint>{t("paidSoFarHint")}</FieldHint>
          </div>
          <div>
            <Label htmlFor={`owe-on-${id}`}>{t("paidSoFarOn")}</Label>
            <Input id={`owe-on-${id}`} name="paidOn" type="date" required defaultValue={spentOn} />
          </div>
          <div>
            <Label htmlFor={`owe-method-${id}`}>{t("paidBy")}</Label>
            <MethodSelect id={`owe-method-${id}`} value={method} onChange={setMethod} />
          </div>
          <div>
            <Label htmlFor={`owe-due-${id}`}>{t("restDue")}</Label>
            <Input id={`owe-due-${id}`} name="dueOn" type="date" />
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? tCommon("saving") : tCommon("save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
