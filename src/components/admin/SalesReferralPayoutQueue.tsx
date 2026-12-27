"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { resolvePayoutRequest } from "@/actions/sales-referrals";
import { useAdminAction } from "@/lib/hooks/useAdminAction";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Input, Label } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";

export interface PayoutRequestRow {
  id: string;
  promoterName: string;
  currency: string;
  amount: number;
  createdAt: string;
}

export function SalesReferralPayoutQueue({ requests }: { requests: PayoutRequestRow[] }) {
  const router = useRouter();
  const { pending, error, run } = useAdminAction();
  const confirm = useConfirm();
  const t = useTranslations("admin.salesReferrals.queue");
  const locale = useLocale();

  function handleResolve(id: string, resolution: "PAID" | "DENIED", form: HTMLFormElement) {
    const formData = new FormData(form);
    run(() => resolvePayoutRequest(id, resolution, formData), () => router.refresh(), resolution === "PAID" ? t("markedPaid") : t("denied"));
  }

  async function handleDeny(id: string, form: HTMLFormElement) {
    if (!(await confirm(t("denyConfirm"), { confirmLabel: t("deny"), danger: true }))) return;
    handleResolve(id, "DENIED", form);
  }

  if (requests.length === 0) {
    return (
      <div className="rounded-xl border border-border-subtle bg-surface p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("heading")}</p>
        <p className="mt-2 text-sm text-charcoal/55">{t("none")}</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border-subtle bg-surface p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("heading")}</p>
      <ul className="mt-3 space-y-4">
        {requests.map((r) => (
          <li key={r.id} className="rounded-lg border border-border-subtle p-4">
            <p className="text-sm text-charcoal">
              {t.rich("requested", {
                name: r.promoterName,
                amount: `${r.currency} ${r.amount.toFixed(2)}`,
                date: new Date(r.createdAt).toLocaleDateString(locale),
                b: (chunks) => <span className="font-medium">{chunks}</span>,
              })}
            </p>
            <form
              className="mt-2 flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
              }}
            >
              <div>
                <Label htmlFor={`ref-${r.id}`}>{t("reference")}</Label>
                <Input id={`ref-${r.id}`} name="paymentReference" placeholder={t("referencePlaceholder")} className="w-56" />
              </div>
              <Button type="button" size="sm" variant="gold" disabled={pending} onClick={(e) => handleResolve(r.id, "PAID", e.currentTarget.closest("form")!)}>
                {t("markPaid")}
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={pending} onClick={(e) => handleDeny(r.id, e.currentTarget.closest("form")!)}>
                {t("deny")}
              </Button>
            </form>
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}
