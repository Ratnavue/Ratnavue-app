"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Input, Label, Select } from "@/components/ui/Field";
import { ExpenseTypeInput, ExpenseTypeOptions } from "@/components/admin/ledger/shared";
import { costLinesTotal, ledgerMoney, type CostLine } from "@/lib/trade-shared";

/** The private-ledger data a gem/jewelry form works with (getListingLedger).
 * Only ever given to an ADMIN's form. */
export interface ListingLedger {
  lots: { id: string; label: string }[];
  expenseTypes: string[];
  lotId: string;
  costLines: CostLine[];
}

export function LotField({ ledger }: { ledger: ListingLedger }) {
  return (
    <div>
      <Label htmlFor="lotId">Bought in lot (optional)</Label>
      <Select id="lotId" name="lotId" defaultValue={ledger.lotId}>
        <option value="">Not from a lot</option>
        {ledger.lots.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
      </Select>
      <p className="mt-1 text-xs text-charcoal/60">
        Internal only. Its sale then counts towards how that lot performed, and the lot&apos;s own cost is used there
        instead of the cost price here, so nothing is counted twice.
      </p>
    </div>
  );
}

/** Cost price as one total, or broken down into named costs that add up to
 * it. Submits `costPrice` either way, plus the lines as `costLines`. */
export function CostPriceField({ currency, initialTotal, ledger, children }: { currency: "LKR" | "USD"; initialTotal: number | null; ledger?: ListingLedger; children: React.ReactNode }) {
  const [breakdown, setBreakdown] = useState((ledger?.costLines.length ?? 0) > 0);
  const [totalValue, setTotalValue] = useState(String(initialTotal ?? ""));
  const [lines, setLines] = useState(() => (ledger?.costLines ?? []).map((l) => ({ label: l.label, amount: String(l.amount) })));
  const sum = costLinesTotal(lines.map((l) => ({ label: l.label, amount: Number(l.amount) || 0 })));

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
    <div className={breakdown ? "sm:col-span-2" : undefined}>
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={breakdown ? undefined : "costPrice"}>Cost Price ({currency})</Label>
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
      <p className="mt-1 text-xs text-charcoal/45">{children}</p>
    </div>
  );
}
