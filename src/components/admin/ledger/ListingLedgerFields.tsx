"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { FieldHint, Input, Label } from "@/components/ui/Field";
import { ExpenseTypeInput, ExpenseTypeOptions } from "@/components/admin/ledger/shared";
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
  expenseTypes: string[];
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
  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-5">
      <p className="font-serif text-lg text-charcoal">Stones from your lots (optional)</p>
      <p className="mb-4 mt-1 text-xs text-charcoal/65">Internal only. What you take here comes off the lot, and its cost is worked out for you.</p>
      <StockSourceRows stock={ledger.stock} rows={sources} onChange={onChange} currency={currency} lkrPerUsd={ledger.lkrPerUsd} />
      <input type="hidden" name="stockSources" value={JSON.stringify(sources.filter((r) => r.itemId || r.quantity))} />
    </section>
  );
}

/** Cost price as one total, or broken down into named costs that add up to
 * it. Submits `costPrice` either way, plus the lines as `costLines`. With
 * stones from stock (`stones`), these are the costs on top of the stones. */
export function CostPriceField({ currency, initialTotal, ledger, stones, children }: { currency: "LKR" | "USD"; initialTotal: number | null; ledger?: ListingLedger; stones?: StoneCosts; children: React.ReactNode }) {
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
        <Label htmlFor={breakdown ? undefined : "costPrice"}>{stones || making ? `Other costs (${currency})` : `Cost Price (${currency})`}</Label>
        {ledger && (
          <button type="button" onClick={breakdown ? startTotal : startBreakdown} className="text-xs text-gold-deep underline">
            {breakdown ? "Enter one total" : "Break it down"}
          </button>
        )}
      </div>
      {breakdown && ledger ? (
        <div className="rounded-lg border border-border-subtle bg-surface p-3">
          <ExpenseTypeOptions types={ledger.expenseTypes} />
          <div className="space-y-2">
            {lines.map((line, i) => {
              const set = (patch: Partial<typeof line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
              return (
                <div key={i} className="flex gap-2">
                  <ExpenseTypeInput aria-label={`Cost ${i + 1} name`} value={line.label} onChange={(e) => set({ label: e.target.value })} placeholder="E.g. Cutting" />
                  <Input aria-label={`Cost ${i + 1} amount`} type="number" min="0" step="0.01" className="max-w-36" value={line.amount} onChange={(e) => set({ amount: e.target.value })} placeholder="0" />
                  <button type="button" aria-label={`Remove cost ${i + 1}`} onClick={() => setLines(lines.filter((_, j) => j !== i))} className="rounded p-2 text-charcoal/50 hover:bg-charcoal/10 hover:text-red-700">
                    <X size={16} />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between">
            <button type="button" onClick={() => setLines([...lines, { label: "", amount: "" }])} className="inline-flex items-center gap-1 text-sm text-gold-deep underline">
              <Plus size={14} /> Add a cost
            </button>
            <p className="text-sm text-charcoal/70">Total <strong className="text-charcoal">{ledgerMoney(sum, currency)}</strong></p>
          </div>
          <input type="hidden" name="costPrice" value={lines.some((l) => l.amount) ? sum : ""} />
        </div>
      ) : (
        <Input id="costPrice" name="costPrice" type="number" step={currency === "LKR" ? "any" : "0.01"} min="0" value={totalValue} onChange={(e) => setTotalValue(e.target.value)} placeholder={currency === "LKR" ? "E.g. 900000" : "E.g. 2600"} />
      )}
      {ledger && <input type="hidden" name="costLines" value={breakdown ? JSON.stringify(lines) : "[]"} />}
      {stones ? (
        <>
          <FieldHint>{making ? "On top of the stones and the making costs below: metal and so on. Don't include those here." : "On top of the stones: metal, setting, cutting and so on. Don't include the stones themselves."}</FieldHint>
          <dl className="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-border-subtle bg-surface p-3 text-sm">
            <TotalCost label="Actual cost" stones={stones.actual} other={otherCosts} making={making} currency={currency} unknown="Set the lot's item costs to see this." />
            <TotalCost label="Predicted cost" stones={stones.predicted} other={otherCosts} making={making} currency={currency} unknown="No sale or estimate for these stones yet." />
          </dl>
          <FieldHint>
            {`Actual is what the stones cost you. Predicted counts them at the best price they've sold for${stones.estimated ? ", or your own estimate where they haven't sold yet" : ""}. The actual cost is saved as the cost price.`}
          </FieldHint>
        </>
      ) : making ? (
        <>
          <FieldHint>On top of the making costs below (CAD design, casting, polishing...): metal and so on. Don&apos;t include those here.</FieldHint>
          <dl className="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-border-subtle bg-surface p-3 text-sm">
            <MakingCost making={making} currency={currency} />
            <div>
              <dt className="text-xs text-charcoal/65">Cost price</dt>
              <dd className="font-medium text-charcoal">{making.total === null ? "Not known" : ledgerMoney(making.total + otherCosts, currency)}</dd>
              <dd className="text-xs text-charcoal/65">{making.total === null ? "Needs today's exchange rate." : `Making ${ledgerMoney(making.total, currency)} + other ${ledgerMoney(otherCosts, currency)}`}</dd>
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
    { label: "Reference price", price: prices.reference },
    { label: "Retail price", price: prices.retail },
  ].filter((r) => r.price !== undefined);

  return (
    <div ref={ref} className="mt-3 rounded-lg border border-border-subtle bg-surface p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-charcoal/65">Profit</p>
      {cost === null ? (
        <p className="mt-1 text-xs text-charcoal/55">Enter a cost price to see the profit.</p>
      ) : (
        <dl className="mt-2 grid grid-cols-2 gap-3 text-sm">
          {rows.map(({ label, price }) => {
            const profit = price == null ? null : price - cost;
            const margin = profit === null || !price ? null : (profit / price) * 100;
            return (
              <div key={label}>
                <dt className="text-xs text-charcoal/65">On {label.toLowerCase()}</dt>
                {profit === null ? (
                  <dd className="text-charcoal/45">No {label.toLowerCase()}</dd>
                ) : (
                  <>
                    <dd className={profit < 0 ? "font-medium text-red-700" : "font-medium text-green-700"}>
                      {profit < 0 ? "−" : ""}
                      {ledgerMoney(Math.abs(profit), currency)}
                    </dd>
                    {margin !== null && <dd className="text-xs text-charcoal/65">{margin.toFixed(1)}% of the price</dd>}
                  </>
                )}
              </div>
            );
          })}
        </dl>
      )}
      {cost !== null && <p className="mt-2 text-xs text-charcoal/45">Price − cost price ({ledgerMoney(cost, currency)}). Internal only.</p>}
    </div>
  );
}

function MakingCost({ making, currency }: { making: NonNullable<ListingLedger["making"]>; currency: string }) {
  return (
    <div>
      <dt className="text-xs text-charcoal/65">Making costs</dt>
      <dd className="font-medium text-charcoal">{making.total === null ? "Not known" : ledgerMoney(making.total, currency)}</dd>
      <dd className="text-xs text-charcoal/65">{`This piece's part of ${making.count} ${making.count === 1 ? "expense" : "expenses"}, worked out for you`}</dd>
    </div>
  );
}

function TotalCost({ label, stones, other, making, currency, unknown }: { label: string; stones: number | null; other: number; making: ListingLedger["making"]; currency: string; unknown: string }) {
  const madeFor = making?.total ?? 0;
  const known = stones !== null && making?.total !== null;
  return (
    <div>
      <dt className="text-xs text-charcoal/65">{label}</dt>
      <dd className="font-medium text-charcoal">{known ? ledgerMoney(stones + other + madeFor, currency) : "Not known"}</dd>
      <dd className="text-xs text-charcoal/65">
        {stones === null ? unknown : !known ? "Needs today's exchange rate." : [`Stones ${ledgerMoney(stones, currency)}`, making && `making ${ledgerMoney(madeFor, currency)}`, `other ${ledgerMoney(other, currency)}`].filter(Boolean).join(" + ")}
      </dd>
    </div>
  );
}
