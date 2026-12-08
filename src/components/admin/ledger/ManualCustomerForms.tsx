"use client";

import { useState } from "react";
import { createManualCustomerAction, deleteManualCustomerAction, linkManualCustomerAction, searchAccountsToMerge, updateManualCustomerAction } from "@/actions/trade";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Input, Label, Textarea, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { useBusyTransition } from "@/lib/hooks/useBusy";

interface CustomerInitial {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  note: string | null;
}

export function ManualCustomerDialog({ initial }: { initial?: CustomerInitial }) {
  const [open, setOpen] = useState(false);
  const { run, error, pending } = useLedgerAction();
  return (
    <>
      <Button type="button" size="sm" variant={initial ? "outline" : "gold"} onClick={() => setOpen(true)}>{initial ? "Edit" : "Add customer"}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? "Edit customer" : "Add a customer"}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => (initial ? updateManualCustomerAction(initial.id, v) : createManualCustomerAction(v)), () => setOpen(false));
          }}
        >
          <div className="sm:col-span-2">
            <Label htmlFor="mc-name">Name</Label>
            <Input id="mc-name" name="name" required maxLength={200} defaultValue={initial?.name} />
          </div>
          <div>
            <Label htmlFor="mc-email">Email (optional)</Label>
            <Input id="mc-email" name="email" type="email" defaultValue={initial?.email ?? ""} />
          </div>
          <div>
            <Label htmlFor="mc-phone">Phone (optional)</Label>
            <Input id="mc-phone" name="phone" maxLength={50} defaultValue={initial?.phone ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="mc-note">Note (optional)</Label>
            <Textarea id="mc-note" name="note" defaultValue={initial?.note ?? ""} />
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? "Saving..." : "Save"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function DeleteManualCustomer({ id, name }: { id: string; name: string }) {
  return <DeleteButton action={() => deleteManualCustomerAction(id)} message={`Delete ${name}?`} />;
}

export function UnlinkAccount({ id }: { id: string }) {
  return <DeleteButton action={() => linkManualCustomerAction(id, null)} message="Undo the merge with this account? Both stay, just separately." label="Undo merge" />;
}

export function MergeWithAccount({ id, name }: { id: string; name: string }) {
  const confirm = useConfirm();
  const [query, setQuery] = useState(name);
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchAccountsToMerge>> | null>(null);
  const [searching, startSearch] = useBusyTransition();
  const { run, error, pending } = useLedgerAction();
  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          startSearch(async () => setResults(await searchAccountsToMerge(query)));
        }}
      >
        <Input aria-label="Find a registered account" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or email" />
        <Button type="submit" size="sm" variant="outline" disabled={searching || query.trim().length < 2}>{searching ? "..." : "Find"}</Button>
      </form>
      {results && (
        <ul className="mt-2 divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {results.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="min-w-0 text-charcoal [overflow-wrap:anywhere]">{u.name ?? "No name"} <span className="text-charcoal/60">{u.email}</span></span>
              <button
                type="button"
                disabled={pending}
                className="shrink-0 text-xs text-gold-deep underline"
                onClick={async () => {
                  if (await confirm(`Merge ${name} with ${u.email}? They won't see any of these sales.`, { confirmLabel: "Merge" })) run(() => linkManualCustomerAction(id, u.id));
                }}
              >
                Merge
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-2 text-sm text-charcoal/60">No registered customer found.</li>}
        </ul>
      )}
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
