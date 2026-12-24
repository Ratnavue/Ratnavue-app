"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { revertOrderToUnpaidAction } from "@/actions/orders";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Textarea, Label, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

/** Reverts a PAID order back to unpaid — a flag for review, not an
 * automatic reversal of what already happened (item sold, points earned,
 * discount code redeemed). See revertOrderToUnpaid's own doc comment.
 * Only ever rendered for an order that's currently PAID.
 *
 * A plain onClick, not a <form action>: awaiting useConfirm() inside a form
 * action deadlocks — React treats the action as a transition, and the
 * confirm dialog's own state update never commits until that transition
 * settles, which it can't since it's waiting on the (unrendered) dialog. */
export function RevertToUnpaidForm({ orderId, orderNumber }: { orderId: string; orderNumber: string }) {
  const t = useTranslations("admin.orders.revert");
  const common = useTranslations("admin.common");
  const message = useAdminMessage();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();
  const confirm = useConfirm();

  async function handleConfirmRevert() {
    setError(null);
    if (!reason.trim()) {
      setError(t("reasonRequired"));
      return;
    }
    if (!(await confirm(t("confirm", { order: orderNumber }), { confirmLabel: t("button"), danger: true }))) {
      return;
    }
    startTransition(async () => {
      const formData = new FormData();
      formData.set("reason", reason);
      const result = await revertOrderToUnpaidAction(orderId, formData);
      if (!result.ok) {
        setError(message(result.error));
        return;
      }
      setOpen(false);
      setReason("");
      router.refresh();
    });
  }

  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t("button")}
      </Button>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-red-200 bg-red-50/50 p-3">
      <div>
        <Label htmlFor={`revert-reason-${orderId}`}>{t("reason")}</Label>
        <Textarea
          id={`revert-reason-${orderId}`}
          name="reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t("placeholder")}
          required
        />
      </div>
      <FieldError>{error ?? undefined}</FieldError>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" disabled={pending} className="border-red-300 text-red-700 hover:bg-red-100" onClick={handleConfirmRevert}>
          {pending ? t("reverting") : t("confirmButton")}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setOpen(false)}>
          {common("cancel")}
        </Button>
      </div>
    </div>
  );
}
