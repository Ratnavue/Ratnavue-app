"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { markCodCollectedByAdmin } from "@/actions/orders";
import { useAdminAction } from "@/lib/hooks/useAdminAction";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Button } from "@/components/ui/Button";

// Shown only for a SHIPPED COD order — the courier handed over the parcel
// and collected the remaining cash (or the full amount, if no deposit was
// required). Runs the full paid pipeline and marks DELIVERED in one go —
// see lib/orders.ts's collectCodPaymentAndDeliver for why these are a
// single action for COD, unlike every other payment method.
export function MarkCodCollectedButton({ orderId, orderNumber }: { orderId: string; orderNumber: string }) {
  const t = useTranslations("admin.orders.collected");
  const common = useTranslations("admin.common");
  const router = useRouter();
  const { pending, error, run } = useAdminAction();
  const confirm = useConfirm();

  async function handleClick() {
    if (!(await confirm(t("confirm", { order: orderNumber })))) return;
    run(() => markCodCollectedByAdmin(orderId), () => router.refresh());
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button type="button" size="sm" variant="gold" disabled={pending} onClick={handleClick}>
        {pending ? common("saving") : t("button")}
      </Button>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
