"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { FieldHint, Input, Label } from "@/components/ui/Field";
import { CostTypeSelect } from "@/components/admin/ledger/shared";
import type { CostTypeGroup } from "@/lib/cost-types-shared";
import { StockSourceRows } from "@/components/admin/ledger/StockSourceRows";
import { sourcesCost, type SourceRow, type StockOption } from "@/lib/stock-shared";
import { costLinesTotal, ledgerMoney, type CostLine } from "@/lib/trade-shared";

/** The private-ledger data a gem/jewelry form works with (getListingLedger).
 * Only ever given to an ADMIN's form. */
export interface ListingLedger {
  stock: StockOption[];
  /** The stones this listing already uses. */
  sources: SourceRow[];
  lkrPerUsd: number | null;
  expenseTypes: CostTypeGroup[];
  costLines: CostLine[];
  /** A jewelry piece's part of its making expenses, in its own currency
   * (total null: one can't be converted yet). Null when it has none. */
  making: { total: number | null; count: number } | null;
}

export interface StoneCosts {
  actual: number | null;
  predicted: number | null;
  /** Some of the predicted cost is the admin's estimate, not a real sale. */
  estimated: boolean;
}

/** What the chosen stones cost, or undefined when none are chosen. */
export function stoneCosts(ledger: ListingLedger | undefined, sources: SourceRow[], currency: "LKR" | "USD"): StoneCosts | undefined {
  const chosen = sources.filter((r) => r.itemId);
  if (!ledger || chosen.length === 0) return undefined;
  return { ...sourcesCost(chosen, ledger.stock, currency, ledger.lkrPerUsd), estimated: chosen.some((r) => ledger.stock.find((s) => s.id === r.itemId)?.topFrom === "estimate") };
}

export function StonesField({ ledger, sources, onChange, currency }: { ledger: ListingLedger; sources: SourceRow[]; onChange: (rows: SourceRow[]) => void; currency: "LKR" | "USD" }) {
  const t = useTranslations("admin.ledger.listing");
  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-5">
      <p className="font-serif text-lg text-charcoal">{t("stonesTitle")}</p>
      <p className="mb-4 mt-1 text-xs text-charcoal/65">{t("stonesHint")}</p>
      <StockSourceRows stock={ledger.stock} rows={sources} onChange={onChange} currency={currency} lkrPerUsd={ledger.lkrPerUsd} />
      <input type="hidden" name="stockSources" value={JSON.stringify(sources.filter((r) => r.itemId || r.quantity))} />
    </section>
  );
}

/** Cost price as one total, or broken down into named costs that add up to
 * it. Submits `costPrice` either way, plus the lines as `costLines`. With
 * stones from stock (`stones`), these are the costs on top of the stones. */
export function CostPriceField({ currency, initialTotal, ledger, stones, children }: { currency: "LKR" | "USD"; initialTotal: number | null; ledger?: ListingLedger; stones?: StoneCosts; children: React.ReactNode }) {
  const t = useTranslations("admin.ledger.listing");
  const [breakdown, setBreakdown] = useState((ledger?.costLines.length ?? 0) > 0);
  const making = ledger?.making ?? null;
  // A worked-out cost price isn't what's typed here: start empty.
  const [totalValue, setTotalValue] = useState(() => (ledger?.sources.some((s) => s.quantity) || making ? "" : String(initialTotal ?? "")));
  const [lines, setLines] = useState(() => (ledger?.costLines ?? []).map((l) => ({ label: l.label, amount: String(l.amount) })));
  const sum = costLinesTotal(lines.map((l) => ({ label: l.label, amount: Number(l.amount) || 0 })));

  const otherCosts = breakdown ? sum : Number(totalValue) || 0;
  const otherEntered = breakdown ? lines.some((l) => l.amount) : totalValue.trim() !== "";
  // The full cost price the server saves: stones (actual) + making + other.
  const fullCost: number | null = stones
    ? stones.actual === null || making?.total === null
      ? null
      : stones.actual + (making?.total ?? 0) + otherCosts
    : making
      ? making.total === null
        ? null
        : making.total + otherCosts
      : otherEntered
        ? otherCosts
        : null;

  function startBreakdown() {
    // Carry the total already entered into the first line.
    if (lines.length === 0) setLines([{ label: "", amount: totalValue }]);
    setBreakdown(true);
  }
  function startTotal() {
    if (lines.some((l) => l.amount)) setTotalValue(String(sum));
    setBreakdown(false);
  }

  return (
    <div className={breakdown || stones || making ? "sm:col-span-2" : undefined}>
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={breakdown ? undefined : "costPrice"}>{stones || making ? t("otherCosts", { currency }) : t("costPrice", { currency })}</Label>
        {ledger && (
          <button type="button" onClick={breakdown ? startTotal : startBreakdown} className="text-xs text-gold-deep underline">
            {breakdown ? t("oneTotal") : t("breakDown")}
          </button>
        )}
      </div>
      {breakdown && ledger ? (
        <div className="rounded-lg border border-border-subtle bg-surface p-3">
          <div className="space-y-2">
            {lines.map((line, i) => {
              const set = (patch: Partial<typeof line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
              return (
                <div key={i} className="flex gap-2">
                  <CostTypeSelect aria-label={t("lineType", { n: i + 1 })} value={line.label} onChange={(e) => set({ label: e.target.value })} types={ledger.expenseTypes} />
                  <Input aria-label={t("lineAmount", { n: i + 1 })} type="number" min="0" step="0.01" className="max-w-36" value={line.amount} onChange={(e) => set({ amount: e.target.value })} placeholder="0" />
                  <button type="button" aria-label={t("removeLine", { n: i + 1 })} onClick={() => setLines(lines.filter((_, j) => j !== i))} className="rounded p-2 text-charcoal/50 hover:bg-charcoal/10 hover:text-red-700">
                    <X size={16} />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between">
            <button type="button" onClick={() => setLines([...lines, { label: "", amount: "" }])} className="inline-flex items-center gap-1 text-sm text-gold-deep underline">
              <Plus size={14} /> {t("addCost")}
            </button>
            <p className="text-sm text-charcoal/70">{t("total")} <strong className="text-charcoal">{ledgerMoney(sum, currency)}</strong></p>
          </div>
          <input type="hidden" name="costPrice" value={lines.some((l) => l.amount) ? sum : ""} />
        </div>
      ) : (
        <Input id="costPrice" name="costPrice" type="number" step={currency === "LKR" ? "any" : "0.01"} min="0" value={totalValue} onChange={(e) => setTotalValue(e.target.value)} placeholder={t("example", { amount: currency === "LKR" ? "900000" : "2600" })} />
      )}
      {ledger && <input type="hidden" name="costLines" value={breakdown ? JSON.stringify(lines) : "[]"} />}
      {stones ? (
        <>
          <FieldHint>{making ? t("onTopStonesMaking") : t("onTopStones")}</FieldHint>
          <dl className="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-border-subtle bg-surface p-3 text-sm">
            <TotalCost label={t("actual")} stones={stones.actual} other={otherCosts} making={making} currency={currency} unknown={t("actualUnknown")} />
            <TotalCost label={t("predicted")} stones={stones.predicted} other={otherCosts} making={making} currency={currency} unknown={t("predictedUnknown")} />
          </dl>
          <FieldHint>
            {stones.estimated ? t("actualVsPredictedEstimate") : t("actualVsPredicted")}
          </FieldHint>
        </>
      ) : making ? (
        <>
          <FieldHint>{t("onTopMaking")}</FieldHint>
          <dl className="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-border-subtle bg-surface p-3 text-sm">
            <MakingCost making={making} currency={currency} />
            <div>
              <dt className="text-xs text-charcoal/65">{t("costPriceShort")}</dt>
              <dd className="font-medium text-charcoal">{making.total === null ? t("notKnown") : ledgerMoney(making.total + otherCosts, currency)}</dd>
              <dd className="text-xs text-charcoal/65">{making.total === null ? t("needsRate") : t("makingPlusOther", { making: ledgerMoney(making.total, currency), other: ledgerMoney(otherCosts, currency) })}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="mt-1 text-xs text-charcoal/45">{children}</p>
      )}
      <ProfitSummary cost={fullCost} currency={currency} />
    </div>
  );
}

const PRICE_FIELDS = {
  USD: { reference: "price", retail: "retailPrice" },
  LKR: { reference: "lkrPrice", retail: "lkrRetailPrice" },
} as const;

function readNumber(form: HTMLFormElement, name: string): number | null | undefined {
  const el = form.elements.namedItem(name);
  if (!(el instanceof HTMLInputElement)) return undefined; // the form has no such field (e.g. a lot's retail price)
  const n = Number(el.value);
  return el.value.trim() === "" || !Number.isFinite(n) ? null : n;
}

/** Live profit on the reference and retail prices — read from the form as
 * they're typed — against the full cost price. Admin only: rendered inside
 * CostPriceField, which staff never see. */
function ProfitSummary({ cost, currency }: { cost: number | null; currency: "LKR" | "USD" }) {
  const t = useTranslations("admin.ledger.listing");
  const ref = useRef<HTMLDivElement>(null);
  const [prices, setPrices] = useState<{ reference?: number | null; retail?: number | null }>({});

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const names = PRICE_FIELDS[currency];
    let frame = 0;
    // Read after React has applied the change, not during the event.
    const read = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setPrices({ reference: readNumber(form, names.reference), retail: readNumber(form, names.retail) }));
    };
    read();
    form.addEventListener("input", read);
    form.addEventListener("change", read);
    return () => {
      cancelAnimationFrame(frame);
      form.removeEventListener("input", read);
      form.removeEventListener("change", read);
    };
  }, [currency]);

  const rows = [
    { key: "reference", price: prices.reference },
    { key: "retail", price: prices.retail },
  ].filter((r) => r.price !== undefined);

  return (
    <div ref={ref} className="mt-3 rounded-lg border border-border-subtle bg-surface p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">{t("profit")}</p>
      {cost === null ? (
        <p className="mt-1 text-xs text-charcoal/55">{t("enterCost")}</p>
      ) : (
        <dl className="mt-2 grid grid-cols-2 gap-3 text-sm">
          {rows.map(({ key, price }) => {
            const profit = price == null ? null : price - cost;
            const margin = profit === null || !price ? null : (profit / price) * 100;
            return (
              <div key={key}>
                <dt className="text-xs text-charcoal/65">{t(`on.${key}`)}</dt>
                {profit === null ? (
                  <dd className="text-charcoal/45">{t(`no.${key}`)}</dd>
                ) : (
                  <>
                    <dd className={profit < 0 ? "font-medium text-red-700" : "font-medium text-green-700"}>
                      {profit < 0 ? "−" : ""}
                      {ledgerMoney(Math.abs(profit), currency)}
                    </dd>
                    {margin !== null && <dd className="text-xs text-charcoal/65">{t("ofPrice", { percent: margin.toFixed(1) })}</dd>}
                  </>
                )}
              </div>
            );
          })}
        </dl>
      )}
      {cost !== null && <p className="mt-2 text-xs text-charcoal/45">{t("profitHint", { cost: ledgerMoney(cost, currency) })}</p>}
    </div>
  );
}

function MakingCost({ making, currency }: { making: NonNullable<ListingLedger["making"]>; currency: string }) {
  const t = useTranslations("admin.ledger.listing");
  return (
    <div>
      <dt className="text-xs text-charcoal/65">{t("makingCosts")}</dt>
      <dd className="font-medium text-charcoal">{making.total === null ? t("notKnown") : ledgerMoney(making.total, currency)}</dd>
      <dd className="text-xs text-charcoal/65">{t("piecePart", { count: making.count })}</dd>
    </div>
  );
}

function TotalCost({ label, stones, other, making, currency, unknown }: { label: string; stones: number | null; other: number; making: ListingLedger["making"]; currency: string; unknown: string }) {
  const t = useTranslations("admin.ledger.listing");
  const madeFor = making?.total ?? 0;
  const known = stones !== null && making?.total !== null;
  return (
    <div>
      <dt className="text-xs text-charcoal/65">{label}</dt>
      <dd className="font-medium text-charcoal">{known ? ledgerMoney(stones + other + madeFor, currency) : t("notKnown")}</dd>
      <dd className="text-xs text-charcoal/65">
        {stones === null ? unknown : !known ? t("needsRate") : [t("partStones", { amount: ledgerMoney(stones, currency) }), making && t("partMaking", { amount: ledgerMoney(madeFor, currency) }), t("partOther", { amount: ledgerMoney(other, currency) })].filter(Boolean).join(" + ")}
      </dd>
    </div>
  );
}
