"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Input, Label } from "@/components/ui/Field";
import { lotPriceBefore, lotRegularPrice } from "@/lib/gem-lot";
import { cn, formatPrice } from "@/lib/utils";

const hint = "mt-1 text-xs text-charcoal/60";

/** The selling price of a lot: per carat (with an optional special price for
 * the whole lot) or one price. Stands in for the retail price field; the
 * server works out the total it saves (see gemstoneSchema). */
export function LotPricingFields({ market, caratWeight, initial }: {
  market: "intl" | "lk";
  caratWeight: number;
  initial?: { isLot: boolean; pricePerCarat: number | null; caratWeight: number; retailPrice: number | null; lkrRetailPrice: number | null };
}) {
  const t = useTranslations("admin.catalog.lotPricing");
  const lk = market === "lk";
  const currency = lk ? "LKR" : "USD";
  const saved = (lk ? initial?.lkrRetailPrice : initial?.retailPrice) ?? null;
  const [pricing, setPricing] = useState<"CARAT" | "LOT">(initial && !initial.pricePerCarat ? "LOT" : "CARAT");
  const [perCarat, setPerCarat] = useState(String(initial?.pricePerCarat ?? ""));
  const total = lotRegularPrice({ isLot: true, pricePerCarat: Number(perCarat) || null, caratWeight });

  return (
    <div className="space-y-4 sm:col-span-2">
      <fieldset>
        <legend className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-charcoal/70">{t("legend", { currency })}</legend>
        <div className="flex flex-wrap gap-2">
          {([["CARAT", t("perCaratOption")], ["LOT", t("lotOption")]] as const).map(([value, label]) => (
            <label key={value} className={cn("cursor-pointer rounded-full border px-4 py-1.5 text-sm", pricing === value ? "border-gold bg-gold/15 text-charcoal" : "border-border-subtle text-charcoal/75")}>
              <input type="radio" name="lotPricing" value={value} checked={pricing === value} onChange={() => setPricing(value)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {pricing === "CARAT" ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="pricePerCarat">{t("perCarat", { currency })}</Label>
            <Input id="pricePerCarat" name="pricePerCarat" type="number" step="0.01" min="0.01" required value={perCarat} onChange={(e) => setPerCarat(e.target.value)} />
            <p className={hint}>
              {total !== null ? t.rich("fullQuantity", { weight: caratWeight, total: formatPrice(total, currency), b: (chunks) => <strong className="text-charcoal">{chunks}</strong> }) : t("multiplied")}
            </p>
          </div>
          <div>
            <Label htmlFor="lotSpecialPrice">{t("special")}</Label>
            <Input id="lotSpecialPrice" name="lotSpecialPrice" type="number" step="1" min="1" defaultValue={initial && lotPriceBefore(initial, saved) !== null ? saved! : ""} />
            <p className={hint}>{t("specialHint")}</p>
          </div>
        </div>
      ) : (
        <div>
          <Label htmlFor="lotPrice">{lk ? t("lotPrice", { currency }) : t("lotPriceOptional", { currency })}</Label>
          <Input id="lotPrice" name={lk ? "lkrRetailPrice" : "retailPrice"} type="number" step={lk ? "1" : "0.01"} min={lk ? "1" : "0"} required={lk} defaultValue={saved ?? ""} />
          {!lk && <p className={hint}>{t("lotPriceHint")}</p>}
        </div>
      )}
    </div>
  );
}
