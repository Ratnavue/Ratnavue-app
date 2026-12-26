"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { HandHeart } from "lucide-react";
import { markOrderHandedOverByAdmin } from "@/actions/orders";
import { useAdminAction } from "@/lib/hooks/useAdminAction";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Button } from "@/components/ui/Button";

/** For a paid order the buyer took with them — a walk-in sale, or collected
 * in person: straight to Delivered, with no carrier or tracking, and no
 * email (see lib/orders.ts's markOrderHandedOver). */
export function MarkHandedOverButton({ orderId, orderNumber, onDone, variant = "outline" }: { orderId: string; orderNumber: string; onDone?: () => void; variant?: "outline" | "gold" }) {
  const t = useTranslations("admin.orders.handOver");
  const common = useTranslations("admin.common");
  const router = useRouter();
  const { pending, error, run } = useAdminAction();
  const confirm = useConfirm();

  async function handleClick() {
    if (!(await confirm(t("confirm", { order: orderNumber })))) return;
    run(
      () => markOrderHandedOverByAdmin(orderId),
      () => {
        router.refresh();
        onDone?.();
      },
      t("done", { order: orderNumber }),
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button type="button" size="sm" variant={variant} disabled={pending} onClick={handleClick} title={t("hint")}>
        <HandHeart className="mr-1.5 h-4 w-4" aria-hidden />
        {pending ? common("saving") : t("button")}
      </Button>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
