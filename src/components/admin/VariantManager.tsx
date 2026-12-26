"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { createJewelryVariant, updateJewelryVariant, deleteJewelryVariant } from "@/actions/catalog-admin";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Input, Label, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

interface Variant {
  id: string;
  label: string;
  retailPrice: number | null;
  lkrRetailPrice: number | null;
  costPrice: number | null;
  stockStatus: string;
  quantity: number;
  reservedCount: number;
  soldCount: number;
}

type VariantT = ReturnType<typeof useTranslations<"admin.catalog.variants">>;

/** "3 on sale · 1 held · 2 sold" — held and sold only when there are any. */
function stockSummary(v: Variant, t: VariantT): string {
  return [
    v.quantity > 0 ? t("onSale", { count: v.quantity }) : t("noneOnSale"),
    v.reservedCount > 0 && t("held", { count: v.reservedCount }),
    v.soldCount > 0 && t("sold", { count: v.soldCount }),
  ].filter(Boolean).join(" · ");
}

/** Opt-in style/size variants for one jewelry piece (Size 7, 18-inch
 * chain, ...) — each with its own stock and an optional price override.
 * Only reachable from an already-saved piece's edit page, same as
 * MediaManager/GemstoneLinkManager alongside it. */
export function VariantManager({ jewelryId, variants, lk, staff = false }: { jewelryId: string; variants: Variant[]; lk: boolean; staff?: boolean }) {
  const router = useRouter();
  const t = useTranslations("admin.catalog.variants");
  const common = useTranslations("admin.common");
  const locale = useLocale();
  const message = useAdminMessage();
  const confirm = useConfirm();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();
  const [editingId, setEditingId] = useState<string | null>(null);
  const priceField = lk ? "lkrRetailPrice" : "retailPrice";
  const currencySymbol = lk ? "Rs." : "$";

  function handleCreate(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await createJewelryVariant(jewelryId, formData);
      if (!result.ok) {
        setError(message(result.error));
        return;
      }
      router.refresh();
    });
  }

  function handleUpdate(variantId: string, formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await updateJewelryVariant(variantId, jewelryId, formData);
      if (!result.ok) {
        setError(message(result.error));
        return;
      }
      setEditingId(null);
      router.refresh();
    });
  }

  async function handleDelete(variant: Variant) {
    if (!(await confirm(t("deleteConfirm", { label: variant.label }), { confirmLabel: t("delete"), danger: true }))) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteJewelryVariant(variant.id, jewelryId);
      if (!result.ok) {
        setError(message(result.error));
        return;
      }
      router.refresh();
    });
  }

  return (
    <div>
      {variants.length === 0 && (
        <p className="text-sm text-charcoal/50">{t("empty")}</p>
      )}

      <ul className="space-y-2">
        {variants.map((v) =>
          editingId === v.id ? (
            <li key={v.id} className="rounded-lg border border-border-subtle bg-ivory-soft p-3">
              <form action={(fd) => handleUpdate(v.id, fd)} className="grid gap-3 sm:grid-cols-4 sm:items-end">
                <div>
                  <Label htmlFor={`jv-label-${v.id}`}>{t("label")}</Label>
                  <Input id={`jv-label-${v.id}`} name="label" defaultValue={v.label} required />
                </div>
                {!staff && (
                <div>
                  <Label htmlFor={`jv-price-${v.id}`}>{t("price")}</Label>
                  <Input
                    id={`jv-price-${v.id}`}
                    name={priceField}
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={(lk ? v.lkrRetailPrice : v.retailPrice) ?? ""}
                    placeholder={t("samePlaceholder")}
                  />
                </div>
                )}
                {!staff && (
                <div>
                  <Label htmlFor={`jv-cost-${v.id}`}>{t("cost")}</Label>
                  <Input id={`jv-cost-${v.id}`} name="costPrice" type="number" step="0.01" min="0" defaultValue={v.costPrice ?? ""} placeholder={t("samePlaceholder")} />
                </div>
                )}
                <div>
                  <Label htmlFor={`jv-qty-${v.id}`}>{t("units")}</Label>
                  <Input id={`jv-qty-${v.id}`} name="quantity" type="number" step="1" min="0" defaultValue={v.quantity} required />
                </div>
                <div className="flex gap-2 sm:col-span-4">
                  <Button type="submit" size="sm" variant="gold" disabled={pending}>{common("save")}</Button>
                  <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setEditingId(null)}>{common("cancel")}</Button>
                </div>
              </form>
            </li>
          ) : (
            <li key={v.id} className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm">
              <span>
                {v.label} — {stockSummary(v, t)}
                {!staff && (lk ? v.lkrRetailPrice : v.retailPrice) != null && ` · ${currencySymbol}${(lk ? v.lkrRetailPrice : v.retailPrice)!.toLocaleString(locale)}`}
              </span>
              <span className="space-x-3">
                <button type="button" className="text-xs text-gold underline" onClick={() => setEditingId(v.id)}>{t("edit")}</button>
                {!staff && <button type="button" className="text-xs text-red-700 underline" disabled={pending} onClick={() => handleDelete(v)}>{t("remove")}</button>}
              </span>
            </li>
          ),
        )}
      </ul>

      <form action={handleCreate} className="mt-4 grid gap-3 sm:grid-cols-5 sm:items-end">
        <div>
          <Label htmlFor="jv-new-label">{t("label")}</Label>
          <Input id="jv-new-label" name="label" placeholder={t("labelPlaceholder")} required />
        </div>
        <div>
          <Label htmlFor="jv-new-qty">{t("units")}</Label>
          <Input id="jv-new-qty" name="quantity" type="number" step="1" min="0" defaultValue={1} required />
        </div>
        {!staff && (
        <div>
          <Label htmlFor="jv-new-price">{t("price")}</Label>
          <Input id="jv-new-price" name={priceField} type="number" step="0.01" min="0" placeholder={t("samePlaceholder")} />
        </div>
        )}
        {!staff && (
        <div>
          <Label htmlFor="jv-new-cost">{t("cost")}</Label>
          <Input id="jv-new-cost" name="costPrice" type="number" step="0.01" min="0" placeholder={t("samePlaceholder")} />
        </div>
        )}
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          {pending ? t("adding") : t("add")}
        </Button>
      </form>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
