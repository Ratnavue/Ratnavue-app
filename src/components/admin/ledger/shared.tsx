"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Input, Select } from "@/components/ui/Field";
import type { ActionResult } from "@/actions/auth";
import { useBusyTransition } from "@/lib/hooks/useBusy";

/** Runs a ledger action: pending and error state, then either goes where the
 * action says or confirms with a toast and refreshes in place. */
export function useLedgerAction() {
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();

  function run(action: () => Promise<ActionResult>, onDone?: () => void) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onDone?.();
        if (result.redirectTo) {
          router.push(result.redirectTo);
        } else {
          toast("Saved");
          router.refresh();
        }
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }
  return { run, error, pending };
}

const EXPENSE_TYPES_LIST = "ledger-expense-types";

/** The admin's expense types, as suggestions for every ExpenseTypeInput on
 * the page. Suggestions only: a one-off name can simply be typed. */
export function ExpenseTypeOptions({ types }: { types: string[] }) {
  return (
    <datalist id={EXPENSE_TYPES_LIST}>
      {types.map((t) => (
        <option key={t} value={t} />
      ))}
    </datalist>
  );
}

export function ExpenseTypeInput(props: React.ComponentProps<typeof Input>) {
  return <Input list={EXPENSE_TYPES_LIST} maxLength={80} autoComplete="off" placeholder="E.g. Travel" {...props} />;
}

export function DeleteButton({ action, message, label = "Delete" }: { action: () => Promise<ActionResult>; message: string; label?: string }) {
  const confirm = useConfirm();
  const { run, error, pending } = useLedgerAction();
  return (
    <span>
      <button
        type="button"
        disabled={pending}
        className="text-xs text-red-700 underline disabled:opacity-50"
        onClick={async () => {
          if (await confirm(message, { confirmLabel: label, danger: true })) run(action);
        }}
      >
        {label}
      </button>
      {error && <span role="alert" className="ml-2 text-xs text-red-700">{error}</span>}
    </span>
  );
}

export function UnitSelect({ value, onChange }: { value: string; onChange: (unit: string) => void }) {
  return (
    <Select aria-label="Counted in" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="PCS">pcs</option>
      <option value="CT">ct</option>
    </Select>
  );
}

export function AddRow({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="mt-3 inline-flex items-center gap-1 text-sm text-gold-deep underline">
      <Plus size={14} /> {children}
    </button>
  );
}

export function RemoveRow({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Remove line" className="justify-self-start rounded p-2.5 text-charcoal/50 hover:bg-charcoal/10 hover:text-red-700">
      <X size={16} />
    </button>
  );
}

/** The submitted form as a plain object of strings. */
export function formValues(form: HTMLFormElement): Record<string, string> {
  return Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)]));
}
