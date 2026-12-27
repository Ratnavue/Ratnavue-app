"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { applyDiscountCode, removeDiscountCode } from "@/actions/discount-codes";
import { Input, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { useBusyTransition } from "@/lib/hooks/useBusy";

// Two very different renders depending on whether a code is already
// applied — a small "have a code?" input beforehand, a plain "remove"
// control once one's attached (re-entering a code makes no sense at that
// point; applyDiscountCode itself refuses a second code anyway).
export function DiscountCodeControl({ appliedCode }: { appliedCode: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();
  const t = useTranslations("cart");

  function handleApply() {
    setError(null);
    startTransition(async () => {
      const result = await applyDiscountCode(value);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setValue("");
      router.refresh();
    });
  }

  function handleRemove() {
    setError(null);
    startTransition(async () => {
      const result = await removeDiscountCode();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  if (appliedCode) {
    return (
      <div className="flex items-center justify-between gap-3 text-sm">
        <p className="text-charcoal/70">
          {t.rich("codeApplied", { code: appliedCode, mono: (chunks) => <span className="font-mono font-medium text-charcoal">{chunks}</span> })}
        </p>
        <button type="button" onClick={handleRemove} disabled={pending} className="text-xs text-charcoal/65 underline hover:text-charcoal disabled:opacity-50">
          {pending ? t("removing") : t("remove")}
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex gap-2">
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t("discountCode")}
          className="max-w-[180px] font-mono uppercase"
        />
        <Button type="button" variant="outline" size="sm" disabled={pending || !value.trim()} onClick={handleApply}>
          {pending ? t("applying") : t("apply")}
        </Button>
      </div>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
