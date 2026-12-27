"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { applyRetailPoints, removeRetailPoints } from "@/actions/retail-cart";
import { Input, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { useBusyTransition } from "@/lib/hooks/useBusy";

// Same shape as RetailDiscountCodeControl, pointed at the rewards-points
// apply/remove actions instead — the amount actually honored is always
// re-clamped at checkout (see resolvePointsRedemption), this just stages
// a number.
export function RetailPointsControl({ balance, staged }: { balance: number; staged: number }) {
  const router = useRouter();
  const t = useTranslations("productExtras");
  const tCart = useTranslations("cart");
  const locale = useLocale();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();

  if (balance <= 0 && staged <= 0) return null;

  function handleApply() {
    setError(null);
    startTransition(async () => {
      const result = await applyRetailPoints(value);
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
      const result = await removeRetailPoints();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  if (staged > 0) {
    return (
      <div className="flex items-center justify-between gap-3 text-sm">
        <p className="text-charcoal/70">
          {t.rich("redeeming", { n: staged.toLocaleString(locale), b: (chunks) => <span className="font-medium text-charcoal">{chunks}</span> })}
        </p>
        <button type="button" onClick={handleRemove} disabled={pending} className="text-xs text-charcoal/65 underline hover:text-charcoal disabled:opacity-50">
          {pending ? tCart("removing") : tCart("remove")}
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-charcoal/70">{t("havePoints", { n: balance.toLocaleString(locale) })}</p>
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t("pointsPlaceholder")}
          inputMode="numeric"
          className="max-w-[140px]"
        />
        <Button type="button" variant="outline" size="sm" disabled={pending || !value.trim()} onClick={handleApply}>
          {pending ? tCart("applying") : tCart("apply")}
        </Button>
      </div>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
