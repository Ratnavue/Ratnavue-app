"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRightLeft, Trash2 } from "lucide-react";
import { changeOrderStatusAction, deleteOrderPaymentAction, moveOrderPaymentAction, recordOrderPaymentAction } from "@/actions/payments";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Input, Label, Textarea, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { formatPrice, cn } from "@/lib/utils";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

export interface PanelPayment {
  id: string;
  amount: number;
  method: string;
  reference: string | null;
  note: string | null;
  receivedAt: string; // ISO
  recordedByName: string | null;
  movedFromOrderNumber: string | null;
}

type StatusTarget = "PAID" | "PAYMENT_REVERSED" | "CANCELLED";

const RECORD_METHODS = ["CASH", "WIRE_TRANSFER", "PAYHERE_CARD", "COD"] as const;

/**
 * An order's payments: what's been received (one row per payment), the
 * balance, recording a new payment, moving one to another order, and
 * changing the order's payment status. See lib/payments.ts for the rules —
 * notably that an order turns paid by itself once fully covered, but is
 * never moved back automatically.
 */
export function OrderPaymentsPanel({
  orderId,
  orderNumber,
  currency,
  total,
  status,
  payments,
  defaultMethod,
  isAdmin,
  statusTargets,
}: {
  orderId: string;
  orderNumber: string;
  currency: "USD" | "LKR";
  total: number;
  status: string;
  payments: PanelPayment[];
  defaultMethod: string;
  isAdmin: boolean;
  statusTargets: StatusTarget[];
}) {
  const t = useTranslations("admin.orders.payments");
  const common = useTranslations("admin.common");
  const methods = useTranslations("admin.paymentMethod");
  const message = useAdminMessage();
  const locale = useLocale();
  const methodLabel = (m: string) => (methods.has(m) ? methods(m) : m);
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, startTransition] = useBusyTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const paid = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
  const owed = Math.max(0, Math.round((total - paid) * 100) / 100);
  const paidStatus = status === "PAID" || status === "SHIPPED" || status === "DELIVERED";
  const canTakePayment = owed > 0.005 && status !== "CANCELLED";

  // Record form
  const [amount, setAmount] = useState(owed > 0 ? String(owed) : "");
  const [method, setMethod] = useState(RECORD_METHODS.includes(defaultMethod as (typeof RECORD_METHODS)[number]) ? defaultMethod : "CASH");
  const [receivedAt, setReceivedAt] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");

  // Move form
  const [movingId, setMovingId] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState("");
  const [moveReason, setMoveReason] = useState("");

  // Status form
  const [target, setTarget] = useState<StatusTarget | "">("");
  const [reason, setReason] = useState("");

  function run(fn: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>, after?: () => void) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await fn();
      if (!result.ok) {
        setError(message(result.error));
        return;
      }
      setNotice(result.message ? message(result.message) : common("done"));
      after?.();
      router.refresh();
    });
  }

  function record() {
    const fd = new FormData();
    fd.set("amount", amount);
    fd.set("method", method);
    fd.set("receivedAt", receivedAt);
    fd.set("reference", reference);
    fd.set("note", note);
    run(() => recordOrderPaymentAction(orderId, fd), () => {
      setReference("");
      setNote("");
      setReceivedAt("");
    });
  }

  async function remove(p: PanelPayment) {
    if (!(await confirm(t("deleteConfirm", { amount: formatPrice(p.amount, currency), order: orderNumber }), { confirmLabel: t("deleteLabel"), danger: true }))) return;
    run(() => deleteOrderPaymentAction(p.id));
  }

  async function move(p: PanelPayment) {
    if (!moveTarget.trim()) {
      setError(t("enterTarget"));
      return;
    }
    if (!(await confirm(t("moveConfirm", { amount: formatPrice(p.amount, currency), order: orderNumber, target: moveTarget.trim().toUpperCase() }), { confirmLabel: t("moveLabel") }))) return;
    const fd = new FormData();
    fd.set("targetOrderNumber", moveTarget);
    fd.set("reason", moveReason);
    run(() => moveOrderPaymentAction(p.id, fd), () => {
      setMovingId(null);
      setMoveTarget("");
      setMoveReason("");
    });
  }

  async function applyStatus() {
    if (!target) return;
    if (target === "PAYMENT_REVERSED" && !reason.trim()) {
      setError(t("reasonRequired"));
      return;
    }
    const text =
      target === "PAID"
        ? owed > 0.005
          ? t("confirmPaidOwed", { order: orderNumber, amount: formatPrice(owed, currency), method: methodLabel(defaultMethod) })
          : t("confirmPaid", { order: orderNumber })
        : target === "CANCELLED"
          ? t("confirmCancel", { order: orderNumber })
          : t("confirmRevert", { order: orderNumber });
    if (!(await confirm(text, { confirmLabel: t(`target.${target}`), danger: target !== "PAID" }))) return;
    const fd = new FormData();
    fd.set("target", target);
    fd.set("reason", reason);
    run(() => changeOrderStatusAction(orderId, fd), () => {
      setTarget("");
      setReason("");
    });
  }

  return (
    <div className="rounded-xl border border-border-subtle bg-surface">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border-subtle px-5 py-3">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("title")}</p>
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex gap-1.5"><dt className="text-charcoal/60">{t("total")}</dt><dd className="text-charcoal">{formatPrice(total, currency)}</dd></div>
          <div className="flex gap-1.5"><dt className="text-charcoal/60">{t("received")}</dt><dd className="text-charcoal">{formatPrice(paid, currency)}</dd></div>
          <div className="flex gap-1.5">
            <dt className="text-charcoal/60">{t("balance")}</dt>
            <dd className={cn("font-medium", owed > 0.005 ? "text-amber-800" : "text-emerald-800")}>{owed > 0.005 ? t("owed", { amount: formatPrice(owed, currency) }) : t("paidInFull")}</dd>
          </div>
        </dl>
      </div>

      {payments.length === 0 ? (
        <p className="px-5 py-4 text-sm text-charcoal/60">
          {paidStatus ? t("legacy") : t("none")}
        </p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {payments.map((p) => (
            <li key={p.id} className="px-5 py-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-charcoal">
                    <span className="font-medium">{formatPrice(p.amount, currency)}</span> · {methodLabel(p.method)}
                    <span className="text-charcoal/60"> · {new Date(p.receivedAt).toLocaleDateString(locale)}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-charcoal/60">
                    {[p.reference && t("ref", { ref: p.reference }), p.note, p.movedFromOrderNumber && t("movedFrom", { order: p.movedFromOrderNumber }), p.recordedByName && t("by", { name: p.recordedByName })]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {isAdmin && (
                  <div className="flex shrink-0 gap-3 text-xs">
                    <button type="button" disabled={pending} onClick={() => setMovingId(movingId === p.id ? null : p.id)} className="inline-flex items-center gap-1 text-gold-deep underline hover:text-charcoal">
                      <ArrowRightLeft size={12} aria-hidden /> {t("move")}
                    </button>
                    <button type="button" disabled={pending} onClick={() => remove(p)} className="inline-flex items-center gap-1 text-red-700 underline">
                      <Trash2 size={12} aria-hidden /> {t("delete")}
                    </button>
                  </div>
                )}
              </div>
              {movingId === p.id && (
                <div className="mt-3 grid gap-2 rounded-lg border border-border-subtle bg-ivory-soft/60 p-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
                  <div>
                    <Label htmlFor={`move-${p.id}`}>{t("toOrder")}</Label>
                    <Input id={`move-${p.id}`} value={moveTarget} onChange={(e) => setMoveTarget(e.target.value)} placeholder="ORD-2026-0012" />
                  </div>
                  <div>
                    <Label htmlFor={`move-why-${p.id}`}>{t("why")}</Label>
                    <Input id={`move-why-${p.id}`} value={moveReason} onChange={(e) => setMoveReason(e.target.value)} placeholder={t("whyPlaceholder")} />
                  </div>
                  <Button type="button" size="sm" variant="gold" disabled={pending} onClick={() => move(p)}>{t("move")}</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {canTakePayment && (
        <div className="border-t border-border-subtle px-5 py-4">
          <p className="text-sm font-medium text-charcoal">{t("record")}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label htmlFor={`pay-amount-${orderId}`}>{t("amount", { currency })}</Label>
              <Input id={`pay-amount-${orderId}`} type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div>
              <Label htmlFor={`pay-method-${orderId}`}>{t("method")}</Label>
              <select
                id={`pay-method-${orderId}`}
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full rounded-md border border-border-subtle bg-surface px-3 py-2.5 text-sm text-charcoal"
              >
                {RECORD_METHODS.map((m) => <option key={m} value={m}>{methodLabel(m)}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor={`pay-date-${orderId}`}>{t("receivedOn")}</Label>
              <Input id={`pay-date-${orderId}`} type="date" value={receivedAt} onChange={(e) => setReceivedAt(e.target.value)} />
            </div>
            <div>
              <Label htmlFor={`pay-ref-${orderId}`}>{t("reference")}</Label>
              <Input id={`pay-ref-${orderId}`} value={reference} onChange={(e) => setReference(e.target.value)} placeholder={t("referencePlaceholder")} />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Label htmlFor={`pay-note-${orderId}`}>{t("note")}</Label>
              <Input id={`pay-note-${orderId}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("notePlaceholder")} />
            </div>
            <div className="flex items-end">
              <Button type="button" variant="gold" className="w-full" disabled={pending} onClick={record}>
                {pending ? common("saving") : t("recordButton")}
              </Button>
            </div>
          </div>
          <p className="mt-2 text-xs text-charcoal/55">{t("hint")}</p>
        </div>
      )}

      {isAdmin && statusTargets.length > 0 && (
        <div className="border-t border-border-subtle px-5 py-4">
          <p className="text-sm font-medium text-charcoal">{t("changeStatus")}</p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div className="min-w-[12rem]">
              <Label htmlFor={`status-${orderId}`}>{t("moveTo")}</Label>
              <select
                id={`status-${orderId}`}
                value={target}
                onChange={(e) => setTarget(e.target.value as StatusTarget | "")}
                className="w-full rounded-md border border-border-subtle bg-surface px-3 py-2.5 text-sm text-charcoal"
              >
                <option value="">{common("choose")}</option>
                {statusTargets.map((s) => <option key={s} value={s}>{t(`target.${s}`)}</option>)}
              </select>
            </div>
            <Button type="button" variant="outline" disabled={pending || !target} onClick={applyStatus}>{t("apply")}</Button>
          </div>
          {target === "PAYMENT_REVERSED" && (
            <div className="mt-3">
              <Label htmlFor={`status-reason-${orderId}`}>{t("reason")}</Label>
              <Textarea id={`status-reason-${orderId}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("reasonPlaceholder")} />
            </div>
          )}
        </div>
      )}

      {(notice || error) && (
        <div className="border-t border-border-subtle px-5 py-3">
          {notice && <p className="text-sm text-emerald-800">{notice}</p>}
          <FieldError>{error ?? undefined}</FieldError>
        </div>
      )}
    </div>
  );
}
