"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { createTradeSaleAction, updateTradeSaleAction } from "@/actions/trade";
import { Input, Label, Select, Textarea, FieldError, FieldHint } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { AddRow, CostTypeSelect, RemoveRow, UnitSelect, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import type { CostTypeGroup } from "@/lib/cost-types-shared";
import { CurrencyFields, inRupees } from "@/components/admin/ledger/CurrencyFields";
import { FirstPaymentFields, PAID_IN_FULL, firstPaymentInput } from "@/components/admin/ledger/Payments";
import { StockSourceRows } from "@/components/admin/ledger/StockSourceRows";
import type { SourceRow, StockOption } from "@/lib/stock-shared";
import { ledgerMoney, saleResult } from "@/lib/trade-shared";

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
  expenseTypes: CostTypeGroup[];
  today: string;
  initial?: SaleInitial;
  defaultCustomerId?: string;
}) {
  const { run, error, pending } = useLedgerAction();
  const t = useTranslations("admin.ledger.saleForm");
  const tCommon = useTranslations("admin.common");
  const [kind, setKind] = useState(initial?.kind ?? "DIRECT");
  const [paid, setPaid] = useState({ currency: initial?.currency ?? "LKR", rate: String(initial?.exchangeRate ?? "") });
  const [amount, setAmount] = useState(String(initial?.amount ?? ""));
  const [cost, setCost] = useState(initial?.costAmount ? String(initial.costAmount) : "");
  const [payment, setPayment] = useState(PAID_IN_FULL);
  const [sources, setSources] = useState(initialSources);
  const [customerId, setCustomerId] = useState(initial?.customerId ?? defaultCustomerId);
  const [stones, setStones] = useState<(typeof blankStone)[]>([]);
  const [expenses, setExpenses] = useState<(typeof blankExpense)[]>([]);

  const commission = kind === "COMMISSION";
  const fromStock = !commission && sources.some((s) => s.itemId);
  const ownCost = !commission && !fromStock;
  const result = saleResult({ amount: inRupees(amount, paid), costAmount: ownCost ? Number(cost) || 0 : 0, receivedLots: toAmounts(stones), expenses: toAmounts(expenses) });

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
      currency: paid.currency,
      exchangeRate: paid.rate,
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
            payment: firstPaymentInput(payment),
          }),
    );
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl space-y-5">

      <section className={`${card} grid gap-4 sm:grid-cols-2`}>
        <div>
          <Label htmlFor="kind">{t("kind")}</Label>
          <Select id="kind" value={kind} onChange={(e) => setKind(e.target.value === "COMMISSION" ? "COMMISSION" : "DIRECT")}>
            <option value="DIRECT">{t("direct")}</option>
            <option value="COMMISSION">{t("commission")}</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="soldAt">{t("date")}</Label>
          <Input id="soldAt" name="soldAt" type="date" required defaultValue={initial?.soldAt ?? today} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="description">{t("description")}</Label>
          <Input id="description" name="description" required maxLength={300} defaultValue={initial?.description} placeholder={t("descriptionPlaceholder")} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="customerId">{t("customer")}</Label>
          <Select id="customerId" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">{t("notRecorded")}</option>
            {!initial && <option value={NEW_CUSTOMER}>{t("newCustomer")}</option>}
            {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </div>
        {customerId === NEW_CUSTOMER && (
          <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
            <div>
              <Label htmlFor="customerName">{t("name")}</Label>
              <Input id="customerName" name="customerName" required maxLength={200} />
            </div>
            <div>
              <Label htmlFor="customerEmail">{t("email")}</Label>
              <Input id="customerEmail" name="customerEmail" type="email" />
            </div>
            <div>
              <Label htmlFor="customerPhone">{t("phone")}</Label>
              <Input id="customerPhone" name="customerPhone" maxLength={50} />
            </div>
          </div>
        )}
      </section>

      <section className={`${card} grid gap-4 sm:grid-cols-2`}>
        <div>
          <Label htmlFor="amount">{payment.payInParts ? t("priceAgreed") : commission ? t("moneyEarned") : t("moneyReceived")}</Label>
          <Input id="amount" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
        </div>
        <CurrencyFields id="sale" amount={amount} value={paid} onChange={setPaid} latestRates={latestRates} hint={t("rupeesHint")} />
        {!initial && <FirstPaymentFields id="sale" label={t("payment")} value={payment} onChange={setPayment} currency={paid.currency} />}
        {!commission && (
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-charcoal/70">{t("fromLots")}</p>
            <StockSourceRows stock={stock} rows={sources} onChange={setSources} currency="LKR" lkrPerUsd={lkrPerUsd} />
          </div>
        )}
        {!fromStock && (
          <div className="sm:col-span-2">
            <Label htmlFor="quantity">{t("pieces")}</Label>
            <Input id="quantity" name="quantity" type="number" min="1" step="1" defaultValue={initial?.quantity ?? ""} />
          </div>
        )}
        {ownCost && (
          <div className="sm:col-span-2">
            <Label htmlFor="cost">{t("cost")}</Label>
            <Input id="cost" type="number" min="0" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0" />
            <FieldHint>{t("costHint")}</FieldHint>
          </div>
        )}
      </section>

      {!initial && (
        <>
          <section className={card}>
            <p className="font-medium text-charcoal">{t("stonesReceived")}</p>
            <p className="mt-0.5 text-xs text-charcoal/60">{t("stonesHint")}</p>
            <div className="mt-3 space-y-3">
              {stones.map((row, i) => {
                const set = (patch: Partial<typeof blankStone>) => setStones(stones.map((r, j) => (j === i ? { ...r, ...patch } : r)));
                return (
                  <div key={i} className="grid grid-cols-2 items-start gap-2 sm:grid-cols-[1fr_5.5rem_5.5rem_7rem_7rem_auto]">
                    <Input aria-label={t("stones")} required className="col-span-2 sm:col-span-1" value={row.name} onChange={(e) => set({ name: e.target.value })} placeholder={t("stonesPlaceholder")} />
                    <Input aria-label={t("quantity")} type="number" min="0" step={row.unit === "CT" ? "any" : "1"} value={row.quantity} onChange={(e) => set({ quantity: e.target.value })} placeholder={t("qty")} />
                    <UnitSelect value={row.unit} onChange={(unit) => set({ unit })} />
                    <Input aria-label={t("agreedValue")} type="number" min="0" step="0.01" value={row.amount} onChange={(e) => set({ amount: e.target.value })} placeholder={t("agreed")} />
                    <Input aria-label={t("estimatedValue")} type="number" min="0" step="0.01" value={row.estimatedValue} onChange={(e) => set({ estimatedValue: e.target.value })} placeholder={t("estimated")} />
                    <RemoveRow onClick={() => setStones(stones.filter((_, j) => j !== i))} />
                  </div>
                );
              })}
            </div>
            <AddRow onClick={() => setStones([...stones, blankStone])}>{t("addStones")}</AddRow>
          </section>

          <section className={card}>
            <p className="font-medium text-charcoal">{t("expenses")}</p>
            <p className="mt-0.5 text-xs text-charcoal/60">{t("expensesHint")}</p>
            <div className="mt-3 space-y-3">
              {expenses.map((row, i) => {
                const set = (patch: Partial<typeof blankExpense>) => setExpenses(expenses.map((r, j) => (j === i ? { ...r, ...patch } : r)));
                return (
                  <div key={i} className="grid grid-cols-2 items-start gap-2 sm:grid-cols-[1fr_8rem_1fr_auto]">
                    <CostTypeSelect aria-label={t("expenseType")} required value={row.category} onChange={(e) => set({ category: e.target.value })} types={expenseTypes} />
                    <Input aria-label={t("expenseAmount")} type="number" min="0" step="0.01" required value={row.amount} onChange={(e) => set({ amount: e.target.value })} placeholder={t("amount")} />
                    <Input aria-label={t("expenseNote")} value={row.note} onChange={(e) => set({ note: e.target.value })} placeholder={t("note")} />
                    <RemoveRow onClick={() => setExpenses(expenses.filter((_, j) => j !== i))} />
                  </div>
                );
              })}
            </div>
            <AddRow onClick={() => setExpenses([...expenses, blankExpense])}>{t("addExpense")}</AddRow>
          </section>
        </>
      )}

      <section className={card}>
        <Label htmlFor="note">{t("note")}</Label>
        <Textarea id="note" name="note" defaultValue={initial?.note ?? ""} />
      </section>

      {!initial && (
        <p className="text-sm text-charcoal/75">
          {fromStock ? t("earnedBeforeLot") : t("profitOnSale")}{" "}
          <strong className="text-charcoal">{ledgerMoney(result.profit, "LKR")}</strong>
        </p>
      )}
      <FieldError>{error ?? undefined}</FieldError>
      <Button type="submit" variant="gold" disabled={pending}>{pending ? tCommon("saving") : initial ? t("saveChanges") : t("record")}</Button>
    </form>
  );
}

