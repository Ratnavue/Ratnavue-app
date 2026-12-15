"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { createExpenseAction, createExpenseTypeAction, deleteExpenseAction, deleteExpenseTypeAction, renameExpenseTypeAction, setExpenseTypeGroupAction, updateExpenseAction } from "@/actions/trade";
import { Input, Label, Select, FieldError, FieldHint } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { AttachedFile, FileInput, useFileSave } from "@/components/admin/ledger/Files";
import { CostTypeSelect, DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { COST_GROUPS, type CostTypeGroup } from "@/lib/cost-types-shared";
import { ledgerMoney, type EditableExpense, type ExpenseRow } from "@/lib/trade-shared";

/** Adds an expense to a sale, to a lot, or (neither) a general one. `tax`
 * asks which period it's for, which is what makes it a tax payment. */
export function ExpenseForm({ types, today, saleId, lotId, tax = false }: { types: CostTypeGroup[]; today: string; saleId?: string; lotId?: string; tax?: boolean }) {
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
      <div>
        <Label htmlFor="expense-category">Type</Label>
        <CostTypeSelect id="expense-category" name="category" required defaultValue="" types={types} />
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

export function ExpenseList({ expenses, empty = "No expenses yet.", types = [] }: { expenses: ExpenseRow[]; empty?: string; types?: CostTypeGroup[] }) {
  if (expenses.length === 0) return <p className="text-sm text-charcoal/60">{empty}</p>;
  return (
    <ul className="divide-y divide-border-subtle">
      {expenses.map((x) => (
        <li key={x.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm">
          <span className="text-charcoal">{x.category}</span>
          <span className="min-w-0 flex-1 basis-24 text-xs text-charcoal/60">{[x.date, x.owner, x.note].filter(Boolean).join(" · ")}</span>
          <span className="tabular-nums text-charcoal">{ledgerMoney(x.amount, x.currency)}</span>
          <AttachedFile kind="expense" id={x.id} hasFile={x.hasFile} />
          <EditExpenseButton expense={x.edit} types={types} />
          <DeleteExpenseButton expense={x} message={`Delete this ${x.category} expense of ${ledgerMoney(x.amount, x.currency)}? You can restore it from the recycle bin for 30 days.`} />
        </li>
      ))}
    </ul>
  );
}

/** Edit on an expense. Saving asks for the admin's username and password
 * again; the server checks them before changing anything. With `artisans`,
 * who it was paid to can be changed too. */
export function EditExpenseButton({ expense, types = [], artisans }: { expense: EditableExpense; types?: CostTypeGroup[]; artisans?: { id: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const { run, error, pending } = useLedgerAction();
  const close = () => {
    setOpen(false);
    // Starts again from the saved values, password fields empty.
    setFormKey((k) => k + 1);
  };
  const p = `edit-${expense.id}`;
  return (
    <>
      <button type="button" className="text-xs text-gold-deep underline" onClick={() => setOpen(true)}>Edit</button>
      <Modal open={open} onClose={close} title={`Edit ${expense.category} expense`}>
        <form
          key={formKey}
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const { username, password, ...v } = formValues(e.currentTarget);
            run(() => updateExpenseAction(expense.id, { username, password }, v), close);
          }}
        >
          <div>
            <Label htmlFor={`${p}-category`}>Type</Label>
            <CostTypeSelect id={`${p}-category`} name="category" required defaultValue={expense.category} types={types} />
          </div>
          {expense.taxPeriod !== null && (
            <div>
              <Label htmlFor={`${p}-period`}>For the period</Label>
              <Input id={`${p}-period`} name="taxPeriod" required maxLength={100} defaultValue={expense.taxPeriod} />
            </div>
          )}
          <div>
            <Label htmlFor={`${p}-amount`}>Amount</Label>
            <Input id={`${p}-amount`} name="amount" type="number" min="0.01" step="0.01" required defaultValue={expense.amount} />
          </div>
          <div>
            <Label htmlFor={`${p}-currency`}>Currency</Label>
            {expense.currencyFixed ? (
              <>
                <Input id={`${p}-currency`} value={expense.currency} disabled />
                <input type="hidden" name="currency" value={expense.currency} />
              </>
            ) : (
              <Select id={`${p}-currency`} name="currency" defaultValue={expense.currency}>
                <option value="LKR">LKR</option>
                <option value="USD">USD</option>
              </Select>
            )}
          </div>
          <div>
            <Label htmlFor={`${p}-date`}>Date</Label>
            <Input id={`${p}-date`} name="spentAt" type="date" required defaultValue={expense.spentOn} />
          </div>
          {artisans && (
            <div>
              <Label htmlFor={`${p}-artisan`}>Paid to</Label>
              <Select id={`${p}-artisan`} name="artisanId" defaultValue={expense.artisanId ?? ""}>
                <option value="">No one in particular</option>
                {artisans.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </Select>
            </div>
          )}
          <div className="sm:col-span-2">
            <Label htmlFor={`${p}-note`}>Note (optional)</Label>
            <Input id={`${p}-note`} name="note" maxLength={500} defaultValue={expense.note ?? ""} />
          </div>

          <ConfirmItsYou id={p} hint="Needed to change an expense." />

          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? "Checking..." : "Save changes"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Delete on an expense: says what goes, and asks for the admin's username
 * and password again before the server moves it to the recycle bin. */
export function DeleteExpenseButton({ expense, message }: { expense: { id: string; category: string }; message: string }) {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const { run, error, pending } = useLedgerAction();
  const close = () => {
    setOpen(false);
    setFormKey((k) => k + 1);
  };
  const p = `delete-${expense.id}`;
  return (
    <>
      <button type="button" className="text-xs text-red-700 underline" onClick={() => setOpen(true)}>Delete</button>
      <Modal open={open} onClose={close} title={`Delete ${expense.category} expense`}>
        <form
          key={formKey}
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const { username, password } = formValues(e.currentTarget);
            run(() => deleteExpenseAction(expense.id, { username, password }), close);
          }}
        >
          <p className="text-sm text-charcoal sm:col-span-2">{message}</p>
          <ConfirmItsYou id={p} hint="Needed to delete an expense." />
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" variant="destructive" disabled={pending}>{pending ? "Checking..." : "Delete"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Username and password fields; the server checks them (lib/reauth.ts). */
function ConfirmItsYou({ id, hint }: { id: string; hint: string }) {
  return (
    <fieldset className="grid gap-4 rounded-lg border border-border-subtle bg-ivory-soft p-3 sm:col-span-2 sm:grid-cols-2">
      <legend className="inline-flex items-center gap-1.5 px-1 text-xs font-medium text-charcoal"><Lock size={12} aria-hidden /> Confirm it&apos;s you</legend>
      <div>
        <Label htmlFor={`${id}-username`}>Username</Label>
        <Input id={`${id}-username`} name="username" type="email" autoComplete="username" required placeholder="The email you sign in with" />
      </div>
      <div>
        <Label htmlFor={`${id}-password`}>Password</Label>
        <Input id={`${id}-password`} name="password" type="password" autoComplete="current-password" required />
      </div>
      <div className="sm:col-span-2"><FieldHint>{hint} Five wrong tries locks this for 15 minutes.</FieldHint></div>
    </fieldset>
  );
}

/** The cost types, clustered: add one under a group, rename one (which
 * renames it on what's already recorded too), move it to another group or
 * take it off the list. */
export function ExpenseTypesManager({ types }: { types: { id: string; name: string; groupName: string }[] }) {
  const { run, error, pending } = useLedgerAction();
  const [name, setName] = useState("");
  const [group, setGroup] = useState<string>(COST_GROUPS[0]);
  const groups = [...COST_GROUPS, ...new Set(types.map((t) => t.groupName).filter((g) => !(COST_GROUPS as readonly string[]).includes(g)))];
  return (
    <div className="max-w-2xl">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => createExpenseTypeAction(name, group), () => setName(""));
        }}
      >
        <Input aria-label="New cost type" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="E.g. Gem show stall" className="min-w-48 flex-1" />
        <Select aria-label="Its group" value={group} onChange={(e) => setGroup(e.target.value)} className="w-auto">
          {COST_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
        </Select>
        <Button type="submit" size="sm" variant="gold" disabled={pending}>Add</Button>
      </form>
      <FieldError>{error ?? undefined}</FieldError>
      {groups.map((g) => {
        const inGroup = types.filter((t) => t.groupName === g);
        if (inGroup.length === 0) return null;
        return (
          <section key={g} className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-charcoal/60">{g}</p>
            <ul className="mt-2 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface px-4">
              {inGroup.map((t) => <ExpenseTypeRow key={t.id} type={t} />)}
            </ul>
          </section>
        );
      })}
      {types.length === 0 && <p className="mt-5 rounded-xl border border-border-subtle bg-surface py-6 text-center text-sm text-charcoal/60">No cost types yet.</p>}
    </div>
  );
}

function ExpenseTypeRow({ type }: { type: { id: string; name: string; groupName: string } }) {
  const { run, error, pending } = useLedgerAction();
  const [name, setName] = useState<string | null>(null);
  return (
    <li className="py-2.5 text-sm">
      {name === null ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="min-w-0 flex-1 text-charcoal">{type.name}</span>
          <Select
            aria-label={`Group of ${type.name}`}
            value={type.groupName}
            disabled={pending}
            onChange={(e) => run(() => setExpenseTypeGroupAction(type.id, e.target.value))}
            className="w-auto py-1 text-xs"
          >
            {COST_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
          </Select>
          <button type="button" className="text-xs text-gold-deep underline" onClick={() => setName(type.name)}>Rename</button>
          <DeleteButton action={() => deleteExpenseTypeAction(type.id)} message={`Take "${type.name}" off the list? Costs already recorded keep it.`} label="Remove" />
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
