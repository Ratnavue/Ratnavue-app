"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Select } from "@/components/ui/Field";
import type { ActionResult } from "@/actions/auth";
import type { CostTypeGroup } from "@/lib/cost-types-shared";
import { useBusyTransition } from "@/lib/hooks/useBusy";

/** Runs a ledger action: pending and error state, then either goes where the
 * action says or confirms with a toast and refreshes in place. Pages shown
 * in other languages pass their own words for the toast and the error. */
export function useLedgerAction(words: { saved?: string; failed?: string } = {}) {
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
          toast(words.saved ?? "Saved");
          router.refresh();
        }
      } catch {
        setError(words.failed ?? "Something went wrong. Please try again.");
      }
    });
  }
  return { run, error, pending };
}

/**
 * Picks a cost type from the admin's list (Admin → Cost Types), grouped by
 * cluster. A value no longer on the list (an old record's, or a type taken
 * off it since) stays selectable, marked as such, so editing that record
 * doesn't silently change what it was for.
 */
export function CostTypeSelect({ types, value, defaultValue, ...props }: Omit<React.ComponentProps<typeof Select>, "children"> & { types: readonly CostTypeGroup[] }) {
  const current = String(value ?? defaultValue ?? "");
  const known = types.some((g) => g.names.includes(current));
  return (
    <Select value={value} defaultValue={defaultValue} {...props}>
      <option value="" disabled>Choose a type…</option>
      {current && !known && <option value={current}>{`${current} (not on the list)`}</option>}
      {types.map((g) => (
        <optgroup key={g.group} label={g.group}>
          {g.names.map((n) => <option key={n} value={n}>{n}</option>)}
        </optgroup>
      ))}
    </Select>
  );
}

export function DeleteButton({ action, message, label = "Delete", words }: { action: () => Promise<ActionResult>; message: string; label?: string; words?: { saved?: string; failed?: string; cancel?: string } }) {
  const confirm = useConfirm();
  const { run, error, pending } = useLedgerAction(words);
  return (
    <span>
      <button
        type="button"
        disabled={pending}
        className="text-xs text-red-700 underline disabled:opacity-50"
        onClick={async () => {
          if (await confirm(message, { confirmLabel: label, cancelLabel: words?.cancel, danger: true })) run(action);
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
