"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import { createExpenseAction, createExpenseTypeAction, deleteExpenseAction, deleteExpenseTypeAction, renameExpenseTypeAction, setExpenseTypeGroupAction, updateExpenseAction } from "@/actions/trade";
import { Input, Label, Select, FieldError, FieldHint } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { AttachedFile, FileInput, useFileSave } from "@/components/admin/ledger/Files";
import { ExpenseBalance } from "@/components/admin/ledger/ExpenseBalance";
import { FirstPaymentFields, PAID_IN_FULL, firstPaymentInput, type FirstPaymentValue } from "@/components/admin/ledger/Payments";
import { CostTypeSelect, DeleteButton, formValues, useCostGroupLabel, useLedgerAction } from "@/components/admin/ledger/shared";
import { COST_GROUPS, type CostTypeGroup } from "@/lib/cost-types-shared";
import { ledgerMoney, type EditableExpense, type ExpenseRow } from "@/lib/trade-shared";

/** Adds an expense to a sale, to a lot, or (neither) a general one. `tax`
 * asks which period it's for, which is what makes it a tax payment. */
export function ExpenseForm({ types, today, saleId, lotId, tax = false }: { types: CostTypeGroup[]; today: string; saleId?: string; lotId?: string; tax?: boolean }) {
  const { setFile, progress, saveWithFile } = useFileSave();
  const { run, error, pending } = useLedgerAction();
  const t = useTranslations("admin.ledger.expenses");
  const [formKey, setFormKey] = useState(0);
  const general = !saleId && !lotId;
  // Owed in parts: only a general expense (one on a sale or a lot is paid with it; tax is paid when recorded).
  const canOwe = general && !tax;
  const [currency, setCurrency] = useState("LKR");
  const [payment, setPayment] = useState<FirstPaymentValue>(PAID_IN_FULL);

  return (
    <form
      key={formKey}
      className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        const v = formValues(e.currentTarget);
        run(() => saveWithFile((file) => createExpenseAction({ currency: "LKR", ...v, saleId, lotId, file, ...(canOwe ? { payment: firstPaymentInput(payment) } : {}) })), () => {
          setFile(null);
          setPayment(PAID_IN_FULL);
          setFormKey((k) => k + 1);
        });
      }}
    >
      <div>
        <Label htmlFor="expense-category">{t("type")}</Label>
        <CostTypeSelect id="expense-category" name="category" required defaultValue="" types={types} />
      </div>
      {tax && (
        <div>
          <Label htmlFor="expense-period">{t("period")}</Label>
          <Input id="expense-period" name="taxPeriod" required maxLength={100} placeholder={t("periodPlaceholder")} />
        </div>
      )}
      <div>
        <Label htmlFor="expense-amount">{t("amount")}</Label>
        <Input id="expense-amount" name="amount" type="number" min="0.01" step="0.01" required />
      </div>
      {general && (
        <div>
          <Label htmlFor="expense-currency">{t("currency")}</Label>
          <Select id="expense-currency" name="currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="LKR">LKR</option>
            <option value="USD">USD</option>
          </Select>
        </div>
      )}
      <div>
        <Label htmlFor="expense-date">{t("date")}</Label>
        <Input id="expense-date" name="spentAt" type="date" required defaultValue={today} />
      </div>
      <div className={general ? "col-span-2 sm:col-span-3" : ""}>
        <Label htmlFor="expense-note">{t("note")}</Label>
        <Input id="expense-note" name="note" maxLength={500} />
      </div>
      {canOwe && <FirstPaymentFields id="expense-pay" label={t("paid")} value={payment} onChange={setPayment} currency={currency} />}
      <div className="col-span-2"><FileInput id="expense-file" label={t("receipt")} onChange={setFile} /></div>
      <div className="col-span-2">
        <Button type="submit" size="sm" variant="gold" disabled={pending}>{progress ?? (pending ? t("adding") : tax ? t("addTax") : t("add"))}</Button>
      </div>
      <FieldError className="col-span-2 sm:col-span-4">{error ?? undefined}</FieldError>
    </form>
  );
}

export function ExpenseList({ expenses, empty, types = [] }: { expenses: ExpenseRow[]; empty?: string; types?: CostTypeGroup[] }) {
  const t = useTranslations("admin.ledger.expenses");
  if (expenses.length === 0) return <p className="text-sm text-charcoal/60">{empty ?? t("empty")}</p>;
  return (
    <ul className="divide-y divide-border-subtle">
      {expenses.map((x) => (
        <li key={x.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm">
          <span className="text-charcoal">{x.category}</span>
          <span className="min-w-0 flex-1 basis-24 text-xs text-charcoal/60">{[x.date, x.owner, x.note].filter(Boolean).join(" · ")}</span>
          <span className="tabular-nums text-charcoal">{ledgerMoney(x.amount, x.currency)}</span>
          <AttachedFile kind="expense" id={x.id} hasFile={x.hasFile} />
          <EditExpenseButton expense={x.edit} types={types} />
          <DeleteExpenseButton expense={x} message={t("deleteConfirm", { category: x.category, amount: ledgerMoney(x.amount, x.currency) })} />
          {x.pay && <div className="w-full"><ExpenseBalance id={x.id} pay={x.pay} spentOn={x.edit.spentOn} /></div>}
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
  const t = useTranslations("admin.ledger.expenses");
  const tCommon = useTranslations("admin.common");
  const close = () => {
    setOpen(false);
    // Starts again from the saved values, password fields empty.
    setFormKey((k) => k + 1);
  };
  const p = `edit-${expense.id}`;
  return (
    <>
      <button type="button" className="text-xs text-gold-deep underline" onClick={() => setOpen(true)}>{t("edit")}</button>
      <Modal open={open} onClose={close} title={t("editTitle", { category: expense.category })}>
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
            <Label htmlFor={`${p}-category`}>{t("type")}</Label>
            <CostTypeSelect id={`${p}-category`} name="category" required defaultValue={expense.category} types={types} />
          </div>
          {expense.taxPeriod !== null && (
            <div>
              <Label htmlFor={`${p}-period`}>{t("period")}</Label>
              <Input id={`${p}-period`} name="taxPeriod" required maxLength={100} defaultValue={expense.taxPeriod} />
            </div>
          )}
          <div>
            <Label htmlFor={`${p}-amount`}>{t("amount")}</Label>
            <Input id={`${p}-amount`} name="amount" type="number" min="0.01" step="0.01" required defaultValue={expense.amount} />
          </div>
          <div>
            <Label htmlFor={`${p}-currency`}>{t("currency")}</Label>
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
            <Label htmlFor={`${p}-date`}>{t("date")}</Label>
            <Input id={`${p}-date`} name="spentAt" type="date" required defaultValue={expense.spentOn} />
          </div>
          {artisans && (
            <div>
              <Label htmlFor={`${p}-artisan`}>{t("paidTo")}</Label>
              <Select id={`${p}-artisan`} name="artisanId" defaultValue={expense.artisanId ?? ""}>
                <option value="">{t("noOne")}</option>
                {artisans.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </Select>
            </div>
          )}
          <div className="sm:col-span-2">
            <Label htmlFor={`${p}-note`}>{t("note")}</Label>
            <Input id={`${p}-note`} name="note" maxLength={500} defaultValue={expense.note ?? ""} />
          </div>

          <ConfirmItsYou id={p} hint={t("needEdit")} />

          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={close}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? t("checking") : t("saveChanges")}</Button>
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
  const t = useTranslations("admin.ledger.expenses");
  const tCommon = useTranslations("admin.common");
  const close = () => {
    setOpen(false);
    setFormKey((k) => k + 1);
  };
  const p = `delete-${expense.id}`;
  return (
    <>
      <button type="button" className="text-xs text-red-700 underline" onClick={() => setOpen(true)}>{t("delete")}</button>
      <Modal open={open} onClose={close} title={t("deleteTitle", { category: expense.category })}>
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
          <ConfirmItsYou id={p} hint={t("needDelete")} />
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={close}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="destructive" disabled={pending}>{pending ? t("checking") : t("delete")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Username and password fields; the server checks them (lib/reauth.ts). */
function ConfirmItsYou({ id, hint }: { id: string; hint: string }) {
  const t = useTranslations("admin.ledger.expenses");
  return (
    <fieldset className="grid gap-4 rounded-lg border border-border-subtle bg-ivory-soft p-3 sm:col-span-2 sm:grid-cols-2">
      <legend className="inline-flex items-center gap-1.5 px-1 text-xs font-medium text-charcoal"><Lock size={12} aria-hidden /> {t("confirmYou")}</legend>
      <div>
        <Label htmlFor={`${id}-username`}>{t("username")}</Label>
        <Input id={`${id}-username`} name="username" type="email" autoComplete="username" required placeholder={t("usernamePlaceholder")} />
      </div>
      <div>
        <Label htmlFor={`${id}-password`}>{t("password")}</Label>
        <Input id={`${id}-password`} name="password" type="password" autoComplete="current-password" required />
      </div>
      <div className="sm:col-span-2"><FieldHint>{hint} {t("lockHint")}</FieldHint></div>
    </fieldset>
  );
}

/** The cost types, clustered: add one under a group, rename one (which
 * renames it on what's already recorded too), move it to another group or
 * take it off the list. */
export function ExpenseTypesManager({ types }: { types: { id: string; name: string; groupName: string }[] }) {
  const { run, error, pending } = useLedgerAction();
  const t = useTranslations("admin.ledger.expenses");
  const groupLabel = useCostGroupLabel();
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
        <Input aria-label={t("newType")} required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("newTypePlaceholder")} className="min-w-48 flex-1" />
        <Select aria-label={t("itsGroup")} value={group} onChange={(e) => setGroup(e.target.value)} className="w-auto">
          {COST_GROUPS.map((g) => <option key={g} value={g}>{groupLabel(g)}</option>)}
        </Select>
        <Button type="submit" size="sm" variant="gold" disabled={pending}>{t("addType")}</Button>
      </form>
      <FieldError>{error ?? undefined}</FieldError>
      {groups.map((g) => {
        const inGroup = types.filter((t) => t.groupName === g);
        if (inGroup.length === 0) return null;
        return (
          <section key={g} className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-charcoal/60">{groupLabel(g)}</p>
            <ul className="mt-2 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface px-4">
              {inGroup.map((t) => <ExpenseTypeRow key={t.id} type={t} />)}
            </ul>
          </section>
        );
      })}
      {types.length === 0 && <p className="mt-5 rounded-xl border border-border-subtle bg-surface py-6 text-center text-sm text-charcoal/60">{t("noTypes")}</p>}
    </div>
  );
}

function ExpenseTypeRow({ type }: { type: { id: string; name: string; groupName: string } }) {
  const { run, error, pending } = useLedgerAction();
  const t = useTranslations("admin.ledger.expenses");
  const tCommon = useTranslations("admin.common");
  const groupLabel = useCostGroupLabel();
  const [name, setName] = useState<string | null>(null);
  return (
    <li className="py-2.5 text-sm">
      {name === null ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="min-w-0 flex-1 text-charcoal">{type.name}</span>
          <Select
            aria-label={t("groupOf", { name: type.name })}
            value={type.groupName}
            disabled={pending}
            onChange={(e) => run(() => setExpenseTypeGroupAction(type.id, e.target.value))}
            className="w-auto py-1 text-xs"
          >
            {COST_GROUPS.map((g) => <option key={g} value={g}>{groupLabel(g)}</option>)}
          </Select>
          <button type="button" className="text-xs text-gold-deep underline" onClick={() => setName(type.name)}>{t("rename")}</button>
          <DeleteButton action={() => deleteExpenseTypeAction(type.id)} message={t("removeTypeConfirm", { name: type.name })} label={t("remove")} />
        </div>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => renameExpenseTypeAction(type.id, name), () => setName(null));
          }}
        >
          <Input aria-label={t("name")} required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" size="sm" variant="gold" disabled={pending}>{tCommon("save")}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setName(null)}>{tCommon("cancel")}</Button>
        </form>
      )}
      <FieldError>{error ?? undefined}</FieldError>
    </li>
  );
}
