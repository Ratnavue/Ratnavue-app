"use client";

import { useState } from "react";
import { createTradeSaleAction, updateTradeSaleAction } from "@/actions/trade";
import { Input, Label, Select, Textarea, FieldError, FieldHint } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { AddRow, ExpenseTypeInput, ExpenseTypeOptions, RemoveRow, UnitSelect, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { StockSourceRows } from "@/components/admin/ledger/StockSourceRows";
import type { SourceRow, StockOption } from "@/lib/stock-shared";
import { FOREIGN_CURRENCIES, ledgerMoney, moneyReceived, saleResult } from "@/lib/trade-shared";

interface Option {
  id: string;
  label: string;
}

export interface SaleInitial {
  id: string;
  kind: "DIRECT" | "COMMISSION";
  soldAt: string;
  description: string;
  note: string | null;
  customerId: string | null;
  /** As it was paid, in `currency`. */
  amount: number;
  currency: string;
  exchangeRate: number | null;
  costAmount: number;
  quantity: number | null;
}

const NEW_CUSTOMER = "new";
const card = "rounded-xl border border-border-subtle bg-surface p-5";
const blankStone = { name: "", quantity: "", unit: "PCS", amount: "", estimatedValue: "", note: "" };
const blankExpense = { category: "", amount: "", note: "" };
const toAmounts = (rows: { amount: string }[]) => rows.map((r) => ({ amount: Number(r.amount) || 0 }));

/** Records a sale, or (with `initial`) edits one. The stones received and
 * expenses are only here when recording: afterwards they're managed on the
 * sale's own page, as lots and expenses in their own right. */
export function SaleForm({ customers, stock, lkrPerUsd, latestRates, sources: initialSources = [], expenseTypes, today, initial, defaultCustomerId = "" }: {
  customers: Option[];
  stock: StockOption[];
  lkrPerUsd: number | null;
  /** Rupees for one unit of each currency, offered as a suggestion. */
  latestRates: Record<string, number>;
  /** The stones it starts with. */
  sources?: SourceRow[];
  expenseTypes: string[];
  today: string;
  initial?: SaleInitial;
  defaultCustomerId?: string;
}) {
  const { run, error, pending } = useLedgerAction();
  const [kind, setKind] = useState(initial?.kind ?? "DIRECT");
  const [currency, setCurrency] = useState(initial?.currency ?? "LKR");
  const [rate, setRate] = useState(String(initial?.exchangeRate ?? ""));
  const [amount, setAmount] = useState(String(initial?.amount ?? ""));
  const [cost, setCost] = useState(initial?.costAmount ? String(initial.costAmount) : "");
  const [sources, setSources] = useState(initialSources);
  const [customerId, setCustomerId] = useState(initial?.customerId ?? defaultCustomerId);
  const [stones, setStones] = useState<(typeof blankStone)[]>([]);
  const [expenses, setExpenses] = useState<(typeof blankExpense)[]>([]);

  const commission = kind === "COMMISSION";
  const foreign = currency !== "LKR";
  const rupees = moneyReceived({ amount: Number(amount) || 0, currency, exchangeRate: Number(rate) || null }).amount;
  const fromStock = !commission && sources.some((s) => s.itemId);
  const ownCost = !commission && !fromStock;
  const result = saleResult({ amount: rupees, costAmount: ownCost ? Number(cost) || 0 : 0, receivedLots: toAmounts(stones), expenses: toAmounts(expenses) });

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = formValues(e.currentTarget);
    const sale = {
      kind,
      soldAt: v.soldAt,
      description: v.description,
      note: v.note,
      customerId: customerId === NEW_CUSTOMER ? null : customerId,
      amount: amount || 0,
      currency,
      exchangeRate: foreign ? rate : null,
      costAmount: ownCost ? cost || 0 : 0,
      sources: commission ? [] : sources.map(({ itemId, quantity }) => ({ itemId, quantity })),
      quantity: v.quantity,
    };
    run(() =>
      initial
        ? updateTradeSaleAction(initial.id, sale)
        : createTradeSaleAction({
            ...sale,
            newCustomer: customerId === NEW_CUSTOMER ? { name: v.customerName, email: v.customerEmail, phone: v.customerPhone } : null,
            stones: stones.map((s) => ({ ...s, amount: s.amount || 0 })),
            expenses: expenses.map((x) => ({ ...x, amount: x.amount || 0 })),
          }),
    );
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl space-y-5">
      <ExpenseTypeOptions types={expenseTypes} />

      <section className={`${card} grid gap-4 sm:grid-cols-2`}>
        <div>
          <Label htmlFor="kind">Type of sale</Label>
          <Select id="kind" value={kind} onChange={(e) => setKind(e.target.value === "COMMISSION" ? "COMMISSION" : "DIRECT")}>
            <option value="DIRECT">My own goods</option>
            <option value="COMMISSION">Commission (someone else&apos;s goods)</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="soldAt">Date</Label>
          <Input id="soldAt" name="soldAt" type="date" required defaultValue={initial?.soldAt ?? today} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="description">What was sold</Label>
          <Input id="description" name="description" required maxLength={300} defaultValue={initial?.description} placeholder="E.g. 2ct yellow sapphire" />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="customerId">Customer</Label>
          <Select id="customerId" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">Not recorded</option>
            {!initial && <option value={NEW_CUSTOMER}>+ New customer</option>}
            {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </div>
        {customerId === NEW_CUSTOMER && (
          <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
            <div>
              <Label htmlFor="customerName">Name</Label>
              <Input id="customerName" name="customerName" required maxLength={200} />
            </div>
            <div>
              <Label htmlFor="customerEmail">Email (optional)</Label>
              <Input id="customerEmail" name="customerEmail" type="email" />
            </div>
            <div>
              <Label htmlFor="customerPhone">Phone (optional)</Label>
              <Input id="customerPhone" name="customerPhone" maxLength={50} />
            </div>
          </div>
        )}
      </section>

      <section className={`${card} grid gap-4 sm:grid-cols-2`}>
        <div>
          <Label htmlFor="amount">{commission ? "Money I earned" : "Money received"}</Label>
          <Input id="amount" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
        </div>
        <div>
          <Label htmlFor="currency">Currency</Label>
          <Select
            id="currency"
            value={currency}
            onChange={(e) => {
              setCurrency(e.target.value);
              setRate("");
            }}
          >
            <option value="LKR">Rupees (LKR)</option>
            {FOREIGN_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </div>
        {foreign && (
          <div className="sm:col-span-2">
            <Label htmlFor="exchangeRate">{`Exchange rate that day (rupees for 1 ${currency})`}</Label>
            <Input id="exchangeRate" type="number" min="0" step="any" required value={rate} onChange={(e) => setRate(e.target.value)} />
            {latestRates[currency] && (
              <button type="button" onClick={() => setRate(String(latestRates[currency]))} className="mt-1.5 text-xs text-gold-deep underline">{`Use the latest rate, ${latestRates[currency]}`}</button>
            )}
            <FieldHint>{`${Number(rate) > 0 ? `Comes to ${ledgerMoney(rupees, "LKR")}. ` : ""}Costs, stone values and expenses on this sale are in rupees.`}</FieldHint>
          </div>
        )}
        {!commission && (
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-charcoal/70">Sold from my lots (optional)</p>
            <StockSourceRows stock={stock} rows={sources} onChange={setSources} currency="LKR" lkrPerUsd={lkrPerUsd} />
          </div>
        )}
        {!fromStock && (
          <div className="sm:col-span-2">
            <Label htmlFor="quantity">Pieces (optional)</Label>
            <Input id="quantity" name="quantity" type="number" min="1" step="1" defaultValue={initial?.quantity ?? ""} />
          </div>
        )}
        {ownCost && (
          <div className="sm:col-span-2">
            <Label htmlFor="cost">What it cost me (optional)</Label>
            <Input id="cost" type="number" min="0" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0" />
            <FieldHint>Leave blank if the money above is already just your profit. For stones from a lot, add them above instead: the lot carries their cost.</FieldHint>
          </div>
        )}
      </section>

      {!initial && (
        <>
          <section className={card}>
            <p className="font-medium text-charcoal">Stones received</p>
            <p className="mt-0.5 text-xs text-charcoal/60">Each line becomes a lot, ready to list or sell. An agreed value counts towards this sale&apos;s profit; an estimated value is only for your reference. Both are optional.</p>
            <div className="mt-3 space-y-3">
              {stones.map((row, i) => {
                const set = (patch: Partial<typeof blankStone>) => setStones(stones.map((r, j) => (j === i ? { ...r, ...patch } : r)));
                return (
                  <div key={i} className="grid grid-cols-2 items-start gap-2 sm:grid-cols-[1fr_5.5rem_5.5rem_7rem_7rem_auto]">
                    <Input aria-label="Stones" required className="col-span-2 sm:col-span-1" value={row.name} onChange={(e) => set({ name: e.target.value })} placeholder="E.g. Blue sapphire, 4mm round, heated" />
                    <Input aria-label="Quantity" type="number" min="0" step={row.unit === "CT" ? "any" : "1"} value={row.quantity} onChange={(e) => set({ quantity: e.target.value })} placeholder="Qty" />
                    <UnitSelect value={row.unit} onChange={(unit) => set({ unit })} />
                    <Input aria-label="Agreed value" type="number" min="0" step="0.01" value={row.amount} onChange={(e) => set({ amount: e.target.value })} placeholder="Agreed" />
                    <Input aria-label="Estimated value" type="number" min="0" step="0.01" value={row.estimatedValue} onChange={(e) => set({ estimatedValue: e.target.value })} placeholder="Estimated" />
                    <RemoveRow onClick={() => setStones(stones.filter((_, j) => j !== i))} />
                  </div>
                );
              })}
            </div>
            <AddRow onClick={() => setStones([...stones, blankStone])}>Add stones</AddRow>
          </section>

          <section className={card}>
            <p className="font-medium text-charcoal">Expenses on this sale</p>
            <p className="mt-0.5 text-xs text-charcoal/60">Travel, commission you paid someone, and so on.</p>
            <div className="mt-3 space-y-3">
              {expenses.map((row, i) => {
                const set = (patch: Partial<typeof blankExpense>) => setExpenses(expenses.map((r, j) => (j === i ? { ...r, ...patch } : r)));
                return (
                  <div key={i} className="grid grid-cols-2 items-start gap-2 sm:grid-cols-[1fr_8rem_1fr_auto]">
                    <ExpenseTypeInput aria-label="Expense type" required value={row.category} onChange={(e) => set({ category: e.target.value })} />
                    <Input aria-label="Expense amount" type="number" min="0" step="0.01" required value={row.amount} onChange={(e) => set({ amount: e.target.value })} placeholder="Amount" />
                    <Input aria-label="Expense note" value={row.note} onChange={(e) => set({ note: e.target.value })} placeholder="Note (optional)" />
                    <RemoveRow onClick={() => setExpenses(expenses.filter((_, j) => j !== i))} />
                  </div>
                );
              })}
            </div>
            <AddRow onClick={() => setExpenses([...expenses, blankExpense])}>Add an expense</AddRow>
          </section>
        </>
      )}

      <section className={card}>
        <Label htmlFor="note">Note (optional)</Label>
        <Textarea id="note" name="note" defaultValue={initial?.note ?? ""} />
      </section>

      {!initial && (
        <p className="text-sm text-charcoal/75">
          {fromStock ? "Earned before the lot's own cost: " : "Profit on this sale: "}
          <strong className="text-charcoal">{ledgerMoney(result.profit, "LKR")}</strong>
        </p>
      )}
      <FieldError>{error ?? undefined}</FieldError>
      <Button type="submit" variant="gold" disabled={pending}>{pending ? "Saving..." : initial ? "Save changes" : "Record sale"}</Button>
    </form>
  );
}

