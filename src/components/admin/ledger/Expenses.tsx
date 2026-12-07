"use client";

import { useState } from "react";
import { createExpenseAction, createExpenseTypeAction, deleteExpenseAction, deleteExpenseTypeAction, renameExpenseTypeAction } from "@/actions/trade";
import { Input, Label, Select, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { AttachedFile, FileInput, useFileSave } from "@/components/admin/ledger/Files";
import { DeleteButton, ExpenseTypeInput, ExpenseTypeOptions, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { ledgerMoney, type ExpenseRow } from "@/lib/trade-shared";

/** Adds an expense to a sale, to a lot, or (neither) a general one. `tax`
 * asks which period it's for, which is what makes it a tax payment. */
export function ExpenseForm({ types, today, saleId, lotId, tax = false }: { types: string[]; today: string; saleId?: string; lotId?: string; tax?: boolean }) {
  const { setFile, progress, saveWithFile } = useFileSave();
  const { run, error, pending } = useLedgerAction();
  const [formKey, setFormKey] = useState(0);
  const general = !saleId && !lotId;

  return (
    <form
      key={formKey}
      className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        run(() => saveWithFile((file) => createExpenseAction({ currency: "LKR", ...v, saleId, lotId, file })), () => {
          setFile(null);
          setFormKey((k) => k + 1);
        });
      }}
    >
      <ExpenseTypeOptions types={types} />
      <div>
        <Label htmlFor="expense-category">Type</Label>
        <ExpenseTypeInput id="expense-category" name="category" required placeholder={tax ? "E.g. Income tax" : general ? "E.g. Marketing" : "E.g. Travel"} />
      </div>
      {tax && (
        <div>
          <Label htmlFor="expense-period">For the period</Label>
          <Input id="expense-period" name="taxPeriod" required maxLength={100} placeholder="E.g. 2026/27, 1st quarter" />
        </div>
      )}
      <div>
        <Label htmlFor="expense-amount">Amount</Label>
        <Input id="expense-amount" name="amount" type="number" min="0.01" step="0.01" required />
      </div>
      {general && (
        <div>
          <Label htmlFor="expense-currency">Currency</Label>
          <Select id="expense-currency" name="currency" defaultValue="LKR">
            <option value="LKR">LKR</option>
            <option value="USD">USD</option>
          </Select>
        </div>
      )}
      <div>
        <Label htmlFor="expense-date">Date</Label>
        <Input id="expense-date" name="spentAt" type="date" required defaultValue={today} />
      </div>
      <div className={general ? "col-span-2 sm:col-span-3" : ""}>
        <Label htmlFor="expense-note">Note (optional)</Label>
        <Input id="expense-note" name="note" maxLength={500} />
      </div>
      <div className="col-span-2"><FileInput id="expense-file" label="Photo of the receipt (optional)" onChange={setFile} /></div>
      <div className="col-span-2">
        <Button type="submit" size="sm" variant="gold" disabled={pending}>{progress ?? (pending ? "Adding..." : tax ? "Add tax payment" : "Add expense")}</Button>
      </div>
      <FieldError className="col-span-2 sm:col-span-4">{error ?? undefined}</FieldError>
    </form>
  );
}

export function ExpenseList({ expenses, empty = "No expenses yet." }: { expenses: ExpenseRow[]; empty?: string }) {
  if (expenses.length === 0) return <p className="text-sm text-charcoal/60">{empty}</p>;
  return (
    <ul className="divide-y divide-border-subtle">
      {expenses.map((x) => (
        <li key={x.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm">
          <span className="text-charcoal">{x.category}</span>
          <span className="min-w-0 flex-1 basis-24 text-xs text-charcoal/60">{[x.date, x.owner, x.note].filter(Boolean).join(" · ")}</span>
          <span className="tabular-nums text-charcoal">{ledgerMoney(x.amount, x.currency)}</span>
          <AttachedFile kind="expense" id={x.id} hasFile={x.hasFile} />
          <DeleteButton action={() => deleteExpenseAction(x.id)} message={`Delete this ${x.category} expense of ${ledgerMoney(x.amount, x.currency)}? You can restore it from the recycle bin for 30 days.`} />
        </li>
      ))}
    </ul>
  );
}

export function ExpenseTypesManager({ types }: { types: { id: string; name: string }[] }) {
  const { run, error, pending } = useLedgerAction();
  const [name, setName] = useState("");
  return (
    <div className="max-w-xl">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => createExpenseTypeAction(name), () => setName(""));
        }}
      >
        <Input aria-label="New expense type" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="E.g. Packaging" />
        <Button type="submit" size="sm" variant="gold" disabled={pending}>Add</Button>
      </form>
      <FieldError>{error ?? undefined}</FieldError>
      <ul className="mt-5 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface px-4">
        {types.map((t) => <ExpenseTypeRow key={t.id} type={t} />)}
        {types.length === 0 && <li className="py-6 text-center text-sm text-charcoal/60">No expense types yet.</li>}
      </ul>
    </div>
  );
}

function ExpenseTypeRow({ type }: { type: { id: string; name: string } }) {
  const { run, error, pending } = useLedgerAction();
  const [name, setName] = useState<string | null>(null);
  return (
    <li className="py-2.5 text-sm">
      {name === null ? (
        <div className="flex items-center gap-3">
          <span className="flex-1 text-charcoal">{type.name}</span>
          <button type="button" className="text-xs text-gold-deep underline" onClick={() => setName(type.name)}>Rename</button>
          <DeleteButton action={() => deleteExpenseTypeAction(type.id)} message={`Take "${type.name}" off the list? Expenses already recorded keep it.`} label="Remove" />
        </div>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => renameExpenseTypeAction(type.id, name), () => setName(null));
          }}
        >
          <Input aria-label="Name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" size="sm" variant="gold" disabled={pending}>Save</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setName(null)}>Cancel</Button>
        </form>
      )}
      <FieldError>{error ?? undefined}</FieldError>
    </li>
  );
}
