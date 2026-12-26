import { useTranslations } from "next-intl";
import { Input, Label } from "@/components/ui/Field";
import { CostPriceField, type ListingLedger, type StoneCosts } from "@/components/admin/ledger/ListingLedgerFields";

interface LkPricingFieldsProps {
  initial?: {
    lkrRetailPrice: number | null;
    lkrPrice: number | null;
    costPrice: number | null;
  };
  /** "gemstone" / "piece" — only used in the helper copy. */
  noun: "gemstone" | "piece";
  /** Leaves out the cost price (STAFF never sees or sets it). */
  hideCost?: boolean;
  /** Replaces the retail price field (a lot of stones has its own). */
  retailField?: React.ReactNode;
  ledger?: ListingLedger;
  stones?: StoneCosts;
}

// Pricing for a Sri Lanka listing: everything in rupees, entered by hand.
// Replaces the dollar price fields, which a Sri Lanka listing doesn't use. The
// retail price is mandatory — every Sri Lanka listing is buyable at a shown
// price (the server enforces this too, see validation/catalog.ts).
export function LkPricingFields({ initial, noun, hideCost = false, ledger, stones, retailField }: LkPricingFieldsProps) {
  const t = useTranslations("admin.catalog.lkPricing");
  return (
    <section className="space-y-5 rounded-xl border border-gold/40 bg-gold/5 p-5">
      <div>
        <p className="font-serif text-lg text-charcoal">{t("title")}</p>
        <p className="mt-1 text-xs text-charcoal/55">{t("intro")}</p>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {retailField ?? <div>
          <Label htmlFor="lkrRetailPrice">{t("retail")}</Label>
          <Input
            id="lkrRetailPrice"
            name="lkrRetailPrice"
            type="number"
            step="1"
            min="1"
            required
            defaultValue={initial?.lkrRetailPrice ?? ""}
            placeholder={t("retailPlaceholder")}
          />
          <p className="mt-1 text-xs text-charcoal/45">{t(`retailHint.${noun}`)}</p>
        </div>}
        <div>
          <Label htmlFor="lkrPrice">{t("reference")}</Label>
          <Input id="lkrPrice" name="lkrPrice" type="number" step="1" min="0" defaultValue={initial?.lkrPrice ?? ""} placeholder={t("referencePlaceholder")} />
          <p className="mt-1 text-xs text-charcoal/45">{t("referenceHint")}</p>
        </div>
        {!hideCost && (
        <CostPriceField currency="LKR" initialTotal={initial?.costPrice ?? null} ledger={ledger} stones={stones}>
          {t(`costHint.${noun}`)}
        </CostPriceField>
        )}
      </div>
    </section>
  );
}
