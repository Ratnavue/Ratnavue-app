"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateSeasonalSale } from "@/actions/page-content";
import { Input, Label, FieldError, FieldHint } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { PIECE_TYPES } from "@/lib/gem-constants";
import { MAX_PERCENT_OFF, hasSaleEnded, saleEndsAt, suggestedEndsOn, type SalePriceSource, type SaleScope, type SaleSettings } from "@/lib/promotion-sale";
import { SEASONAL_THEMES, type SeasonalThemeKey } from "@/lib/seasonal-themes";
import type { Market } from "@/lib/market-shared";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { cn } from "@/lib/utils";

const SCOPES: { value: SaleScope; label: string; hint: string }[] = [
  { value: "none", label: "Hand-picked items only", hint: "Only the items in this theme's collection below, each at its own price." },
  { value: "all", label: "Everything", hint: "Every listed gemstone and jewelry piece with a price, at the same % off." },
  { value: "categories", label: "Chosen categories", hint: "Only the gem types and jewelry types you tick." },
];

function pieceTypeLabel(value: string): string {
  const words = value.toLowerCase().split("_").join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function formatDay(isoDay: string): string {
  return new Date(`${isoDay}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** One theme's sale: percent off, what it covers, and when it ends. The
 * end date applies to the whole promotion, hand-picked items included. */
export function SeasonalSaleEditor({
  theme,
  initial,
  minerals,
  isActiveTheme,
  market,
}: {
  theme: SeasonalThemeKey;
  initial: SaleSettings;
  minerals: { id: string; name: string }[];
  isActiveTheme: boolean;
  market: Market;
}) {
  const router = useRouter();
  const [scope, setScope] = useState<SaleScope>(initial.scope);
  const [priceSource, setPriceSource] = useState<SalePriceSource>(initial.priceSource);
  const [percentOff, setPercentOff] = useState(String(initial.percentOff));
  const [mineralIds, setMineralIds] = useState<string[]>(initial.mineralIds);
  const [pieceTypes, setPieceTypes] = useState<string[]>(initial.pieceTypes);
  const [endsOn, setEndsOn] = useState(initial.endsOn ?? "");
  const [popup, setPopup] = useState(initial.popup);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useBusyTransition();

  const seasonEnd = suggestedEndsOn(SEASONAL_THEMES[theme].dates);
  const endsInPast = endsOn !== "" && hasSaleEnded(saleEndsAt(endsOn));

  function toggle(list: string[], value: string): string[] {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  function handleSave() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await updateSeasonalSale(theme, { scope, priceSource, percentOff: Number(percentOff), mineralIds, pieceTypes, endsOn: endsOn || null, popup }, market);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  return (
    <div className="max-w-3xl space-y-6">
      <fieldset>
        <legend className="text-sm font-medium text-charcoal">What&apos;s on sale</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {SCOPES.map((option) => (
            <label
              key={option.value}
              className={cn(
                "cursor-pointer rounded-lg border p-3 text-sm transition-colors",
                scope === option.value ? "border-gold bg-gold/10" : "border-border-subtle hover:border-charcoal/40",
              )}
            >
              <span className="flex items-center gap-2 font-medium text-charcoal">
                <input type="radio" name={`sale-scope-${theme}`} value={option.value} checked={scope === option.value} onChange={() => setScope(option.value)} />
                {option.label}
              </span>
              <span className="mt-1 block text-xs text-charcoal/60">{option.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {scope !== "none" && (
        <div>
          <fieldset>
            <legend className="text-sm font-medium text-charcoal">Sale price</legend>
            <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm text-charcoal/80">
              <label className="flex items-center gap-2">
                <input type="radio" name={`sale-source-${theme}`} checked={priceSource === "percent"} onChange={() => setPriceSource("percent")} />
                A % off the retail price
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name={`sale-source-${theme}`} checked={priceSource === "reference"} onChange={() => setPriceSource("reference")} />
                Each item&apos;s own reference price
              </label>
            </div>
          </fieldset>
          {priceSource === "reference" ? (
            <FieldHint>
              The retail price is struck through and the item sells at its Reference Price. Items with no reference
              price, or one that isn&apos;t below the retail price, stay at full price. Hand-picked items below keep
              their own price.
            </FieldHint>
          ) : (
            <>
              <Label htmlFor={`sale-percent-${theme}`} className="mt-4">Discount (% off the regular price)</Label>
              <div className="flex items-center gap-2">
                <Input
                  id={`sale-percent-${theme}`}
                  type="number"
                  min={1}
                  max={MAX_PERCENT_OFF}
                  step={1}
                  value={percentOff}
                  onChange={(e) => setPercentOff(e.target.value)}
                  className="w-28"
                />
                <span className="text-sm text-charcoal/60">%</span>
              </div>
              <FieldHint>
                Hand-picked items below keep their own price. Items with no price (Request a Quote) aren&apos;t discounted.
              </FieldHint>
            </>
          )}
        </div>
      )}

      {scope === "categories" && (
        <div className="grid gap-6 sm:grid-cols-2">
          <fieldset>
            <legend className="text-sm font-medium text-charcoal">Gem types</legend>
            <div className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border-subtle p-3">
              {minerals.map((m) => (
                <label key={m.id} className="flex items-center gap-2 text-sm text-charcoal/80">
                  <input type="checkbox" checked={mineralIds.includes(m.id)} onChange={() => setMineralIds(toggle(mineralIds, m.id))} />
                  {m.name}
                </label>
              ))}
              {minerals.length === 0 && <p className="text-sm text-charcoal/50">No gem types set up yet.</p>}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-medium text-charcoal">Jewelry types</legend>
            <div className="mt-2 space-y-1 rounded-lg border border-border-subtle p-3">
              {PIECE_TYPES.map((p) => (
                <label key={p} className="flex items-center gap-2 text-sm text-charcoal/80">
                  <input type="checkbox" checked={pieceTypes.includes(p)} onChange={() => setPieceTypes(toggle(pieceTypes, p))} />
                  {pieceTypeLabel(p)}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      )}

      <div>
        <Label htmlFor={`sale-ends-${theme}`}>Sale ends on</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input id={`sale-ends-${theme}`} type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} className="w-48" />
          {seasonEnd && seasonEnd !== endsOn && (
            <Button type="button" variant="outline" size="sm" onClick={() => setEndsOn(seasonEnd)}>
              Use season end ({formatDay(seasonEnd)})
            </Button>
          )}
          {endsOn && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setEndsOn("")}>
              No end date
            </Button>
          )}
        </div>
        <FieldHint>
          {endsOn
            ? `Ends at 11:59 pm Sri Lanka time on ${formatDay(endsOn)}. Shoppers see a countdown, and every sale price (hand-picked ones too) goes back to normal by itself.`
            : "No end date: the sale runs until you switch the page off, with no countdown."}
        </FieldHint>
        {endsInPast && <p className="mt-1 text-sm text-red-700">That date has already passed — nothing will be on sale.</p>}
      </div>

      <label className="flex items-start gap-3 rounded-lg border border-border-subtle p-3 text-sm">
        <input type="checkbox" className="mt-0.5" checked={popup} onChange={(e) => setPopup(e.target.checked)} />
        <span>
          <span className="block font-medium text-charcoal">Show a countdown popup</span>
          <span className="mt-0.5 block text-xs text-charcoal/60">
            Every visitor, guest or signed in, sees a popup with this theme&apos;s heading, the offer and the countdown,
            a moment after the page loads. They can close it; it comes back in their next browser session or after
            they sign in. Not shown on the promotions pages, checkout, or sign-in pages.
          </span>
        </span>
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="gold" size="sm" disabled={pending} onClick={handleSave}>
          {pending ? "Saving..." : "Save Sale"}
        </Button>
        {saved && !error && <span className="text-sm text-green-700">Saved.</span>}
        {!isActiveTheme && <span className="text-sm text-charcoal/60">Takes effect once this theme is active and the page is Live.</span>}
      </div>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
