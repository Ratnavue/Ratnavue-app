"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { submitOrderShippingDetailsAction } from "@/actions/orders";
import { Input, Label, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { useBusyState } from "@/lib/hooks/useBusy";

/** Shown on an order created from an accepted quote/sourcing request
 * (needsShippingDetails: true — see lib/orders.ts) in place of the usual
 * read-only shipping address, since one was never collected for it the
 * way checkout collects one. Same fields as checkout's own shipping step. */
export function OrderShippingDetailsForm({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useBusyState(false);
  const t = useTranslations("account");

  async function handleSubmit(formData: FormData) {
    setError(null);
    setPending(true);
    try {
      const result = await submitOrderShippingDetailsAction(orderId, formData);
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

  return (
    <form action={handleSubmit} className="space-y-4">
      <p className="text-sm text-charcoal/70">
        {t("shipping.intro")}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="firstName">{t("shipping.firstName")}</Label>
          <Input id="firstName" name="firstName" required />
        </div>
        <div>
          <Label htmlFor="lastName">{t("shipping.lastName")}</Label>
          <Input id="lastName" name="lastName" required />
        </div>
      </div>
      <div>
        <Label htmlFor="phone">{t("shipping.phone")}</Label>
        <Input id="phone" name="phone" required />
      </div>
      <div>
        <Label htmlFor="address">{t("shipping.address")}</Label>
        <Input id="address" name="address" required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="city">{t("shipping.city")}</Label>
          <Input id="city" name="city" required />
        </div>
        <div>
          <Label htmlFor="country">{t("shipping.country")}</Label>
          <Input id="country" name="country" required />
        </div>
      </div>
      <FieldError>{error ?? undefined}</FieldError>
      <Button type="submit" variant="gold" disabled={pending}>
        {pending ? t("shipping.saving") : t("shipping.save")}
      </Button>
    </form>
  );
}
