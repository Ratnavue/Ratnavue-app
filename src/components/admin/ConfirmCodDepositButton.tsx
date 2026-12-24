"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { confirmCodDepositReceivedByAdmin } from "@/actions/orders";
import { useAdminAction } from "@/lib/hooks/useAdminAction";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Button } from "@/components/ui/Button";
import { formatPrice } from "@/lib/utils";

// Shown only while a COD order's required deposit is still outstanding —
// see lib/orders.ts's confirmCodDepositReceived. Unlike markOrderPaid,
// this never touches the order's status (it's a partial payment).
export function ConfirmCodDepositButton({
  orderId, orderNumber, amount, currency,
}: { orderId: string; orderNumber: string; amount: number; currency: "USD" | "LKR" }) {
  const t = useTranslations("admin.orders.deposit");
  const common = useTranslations("admin.common");
  const router = useRouter();
  const { pending, error, run } = useAdminAction();
  const confirm = useConfirm();

  async function handleClick() {
    if (!(await confirm(t("confirm", { amount: formatPrice(amount, currency), order: orderNumber })))) return;
    run(() => confirmCodDepositReceivedByAdmin(orderId), () => router.refresh());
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
