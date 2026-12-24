"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { updateCartContent, updateLkPaymentsContent } from "@/actions/page-content";
import { Textarea, Label, FieldError, FieldHint } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

// "cart" is the wholesale cart's wire instructions; "lk" is the Sri Lanka
// store's bank-transfer instructions for retail orders (same shape, own key).
export function CartContentForm({ initialInstructions, variant = "cart" }: { initialInstructions: string; variant?: "cart" | "lk" }) {
  const t = useTranslations("admin.orders.instructions");
  const common = useTranslations("admin.common");
  const message = useAdminMessage();
  const [value, setValue] = useState(initialInstructions);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();

  function handleSave() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await (variant === "lk" ? updateLkPaymentsContent(value) : updateCartContent(value));
      if (!result.ok) {
        setError(message(result.error));
        return;
      }
      setSaved(true);
    });
  }

  return (
    <div className="rounded-xl border border-border-subtle bg-surface p-5">
      <p className="font-serif text-lg text-charcoal">{variant === "lk" ? t("titleLk") : t("titleCart")}</p>
      <p className="mt-1 text-xs text-charcoal/50">{variant === "lk" ? t("introLk") : t("introCart")}</p>
      <div className="mt-4">
        <Label htmlFor={`wireInstructions-${variant}`}>{t("label")}</Label>
        <Textarea
          id={`wireInstructions-${variant}`}
          rows={5}
          value={value}
          onChange={(e) => { setValue(e.target.value); setSaved(false); }}
        />
        <FieldHint>{t("hint")}</FieldHint>
        <FieldError>{error ?? undefined}</FieldError>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button type="button" variant="gold" size="sm" disabled={pending} onClick={handleSave}>
          {pending ? common("saving") : common("save")}
        </Button>
        {saved && !error && <span className="text-sm text-green-700">{common("savedDot")}</span>}
      </div>
    </div>
  );
}
