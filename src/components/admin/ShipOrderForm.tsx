"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { markOrderShippedByAdmin } from "@/actions/orders";
import { useAdminAction } from "@/lib/hooks/useAdminAction";
import { Input, Label, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export function ShipOrderForm({ orderId, orderNumber }: { orderId: string; orderNumber: string }) {
  const t = useTranslations("admin.orders.ship");
  const common = useTranslations("admin.common");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { pending, error, run } = useAdminAction();

  function handleSubmit(formData: FormData) {
    run(
      () => markOrderShippedByAdmin(orderId, formData),
      () => {
        setOpen(false);
        router.refresh();
      },
    );
  }

  return (
    <>
      <Button type="button" size="sm" variant="gold" onClick={() => setOpen(true)}>{t("button")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("title", { order: orderNumber })}>
        <form action={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="carrier">{t("carrier")}</Label>
            <Input id="carrier" name="carrier" required placeholder={t("carrierPlaceholder")} />
          </div>
          <div>
            <Label htmlFor="trackingNumber">{t("tracking")}</Label>
            <Input id="trackingNumber" name="trackingNumber" required />
          </div>
          <div>
            <Label htmlFor="trackingUrl">{t("trackingUrl")}</Label>
            <Input id="trackingUrl" name="trackingUrl" type="url" placeholder="https://..." />
          </div>
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{common("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>
              {pending ? common("saving") : t("submit")}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
