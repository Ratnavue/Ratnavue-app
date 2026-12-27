"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { requestRefundAction } from "@/actions/refunds";
import { Select, Textarea, Label, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { useBusyState } from "@/lib/hooks/useBusy";

const REASONS = ["DAMAGED", "NOT_AS_DESCRIBED", "CHANGED_MIND", "WRONG_ITEM", "OTHER"] as const;

/** Starts a refund/return on a paid order — see lib/refunds.ts. The actual
 * conversation about it happens in this order's own message thread below;
 * this just records the request and its reason for an admin to resolve. */
export function RefundRequestForm({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useBusyState(false);
  const t = useTranslations("account");

  async function handleSubmit(formData: FormData) {
    setError(null);
    setPending(true);
    try {
      const result = await requestRefundAction(orderId, formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    } catch {
      setError(t("genericError"));
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t("refund.start")}
      </Button>
    );
  }

  return (
    <form action={handleSubmit} className="space-y-3">
      <div>
        <Label htmlFor="reason">{t("refund.reason")}</Label>
        <Select id="reason" name="reason" defaultValue="DAMAGED">
          {REASONS.map((r) => <option key={r} value={r}>{t(`refund.reasons.${r}`)}</option>)}
        </Select>
      </div>
      <div>
        <Label htmlFor="reasonNotes">{t("refund.more")}</Label>
        <Textarea id="reasonNotes" name="reasonNotes" placeholder={t("refund.placeholder")} />
      </div>
      <FieldError>{error ?? undefined}</FieldError>
      <div className="flex gap-2">
        <Button type="submit" variant="gold" size="sm" disabled={pending}>
          {pending ? t("refund.submitting") : t("refund.submit")}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setOpen(false)}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
