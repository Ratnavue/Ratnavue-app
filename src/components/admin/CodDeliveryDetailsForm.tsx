"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { setCodDeliveryDetailsByAdmin } from "@/actions/orders";
import { useAdminAction } from "@/lib/hooks/useAdminAction";
import { Input, Label, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

// Who's actually collecting cash at the door for a COD order, and a link
// to track the delivery — distinct from the carrier/tracking fields
// ShipOrderForm sets (those feed 17track; this is plain metadata). Shown
// from SHIPPED onward and freely re-openable to edit — see
// lib/orders.ts's setCodDeliveryDetails.
export function CodDeliveryDetailsForm({
  orderId, orderNumber, defaultAgentName, defaultAgentReference, defaultTrackingUrl,
}: {
  orderId: string;
  orderNumber: string;
  defaultAgentName?: string | null;
  defaultAgentReference?: string | null;
  defaultTrackingUrl?: string | null;
}) {
  const t = useTranslations("admin.orders.agent");
  const common = useTranslations("admin.common");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { pending, error, run } = useAdminAction();
  const hasDetails = !!(defaultAgentName || defaultAgentReference || defaultTrackingUrl);

  function handleSubmit(formData: FormData) {
    run(
      () => setCodDeliveryDetailsByAdmin(orderId, formData),
      () => {
        setOpen(false);
        router.refresh();
      },
    );
  }

  return (
    <>
      <Button type="button" size="sm" variant={hasDetails ? "outline" : "gold"} onClick={() => setOpen(true)}>
        {hasDetails ? t("edit") : t("add")}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("title", { order: orderNumber })}>
        <form action={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="agentName">{t("name")}</Label>
            <Input id="agentName" name="agentName" defaultValue={defaultAgentName ?? ""} placeholder={t("namePlaceholder")} />
          </div>
          <div>
            <Label htmlFor="agentReference">{t("reference")}</Label>
            <Input id="agentReference" name="agentReference" defaultValue={defaultAgentReference ?? ""} placeholder={t("referencePlaceholder")} />
          </div>
          <div>
            <Label htmlFor="trackingUrl">{t("trackingUrl")}</Label>
            <Input id="trackingUrl" name="trackingUrl" type="url" defaultValue={defaultTrackingUrl ?? ""} placeholder="https://..." />
          </div>
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{common("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>
              {pending ? common("saving") : common("save")}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
