"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { applyRetailDiscountCode, removeRetailDiscountCode } from "@/actions/retail-cart";
import { Input, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { useBusyTransition } from "@/lib/hooks/useBusy";

// Same shape as quote/DiscountCodeControl, pointed at the retail cart's
// own apply/remove actions instead of the wholesale Cart's.
export function RetailDiscountCodeControl({ appliedCode, hasSaleItems = false }: { appliedCode: string | null; /** The cart holds seasonal sale items, which a code doesn't come off. */ hasSaleItems?: boolean }) {
  const t = useTranslations("cart");
  const tSale = useTranslations("sale");
  const saleNote = hasSaleItems && <p className="mt-2 text-xs text-charcoal/60">{tSale("codeNotOnSale")}</p>;
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();

  function handleApply() {
    setError(null);
    startTransition(async () => {
      const result = await applyRetailDiscountCode(value);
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
      const result = await removeRetailDiscountCode();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  if (appliedCode) {
    return (
      <div>
        <div className="flex items-center justify-between gap-3 text-sm">
          <p className="text-charcoal/70">
            {t.rich("codeApplied", { code: appliedCode, mono: (chunks) => <span className="font-mono font-medium text-charcoal">{chunks}</span> })}
          </p>
          <button type="button" onClick={handleRemove} disabled={pending} className="text-xs text-charcoal/65 underline hover:text-charcoal disabled:opacity-50">
            {pending ? t("removing") : t("remove")}
          </button>
        </div>
        {saleNote}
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
      {saleNote}
    </div>
  );
}
