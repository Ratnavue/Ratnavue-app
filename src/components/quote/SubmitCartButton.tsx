"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { submitCart } from "@/actions/cart";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Button } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { useBusyTransition } from "@/lib/hooks/useBusy";

export function SubmitCartButton() {
  const router = useRouter();
  const [pending, startTransition] = useBusyTransition();
  const [error, setError] = useState<string | null>(null);
  const confirm = useConfirm();
  const t = useTranslations("account");

  async function handleSubmit() {
    if (!(await confirm(t("cart.submitConfirm")))) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await submitCart();
        if (!result.ok) {
          setError(result.error);
          return;
        }
        router.refresh();
      } catch {
        setError(t("genericError"));
      }
    });
  }

  return (
    <div>
      <Button type="button" variant="gold" size="lg" disabled={pending} onClick={handleSubmit}>
        {pending ? t("cart.submitting") : t("cart.submit")}
      </Button>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
