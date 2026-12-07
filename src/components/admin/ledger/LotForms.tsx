"use client";

import { useState, useTransition } from "react";
import { createLotAction, searchListingsForLot, setListingLotAction, updateLotAction } from "@/actions/trade";
import { Input, Label, Select, Textarea, FieldError, FieldHint } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { formValues, useLedgerAction } from "@/components/admin/ledger/shared";

export interface LotInitial {
  id: string;
  name: string;
  note: string | null;
  amount: number;
  estimatedValue: number | null;
  currency: string;
  quantity: number | null;
  acquiredAt: string;
  received: boolean;
}

/** Opens the lot form: a new lot, stones received on a sale (`saleId`), or
 * an existing lot (`initial`). */
export function LotDialog({ today, initial, saleId, buttonLabel }: { today: string; initial?: LotInitial; saleId?: string; buttonLabel: string }) {
  const [open, setOpen] = useState(false);
  const { run, error, pending } = useLedgerAction();
  const received = !!saleId || !!initial?.received;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = formValues(e.currentTarget);
    const data = { ...v, amount: v.amount || 0 };
    run(() => (initial ? updateLotAction(initial.id, data) : createLotAction({ currency: "LKR", ...data, saleId })), () => setOpen(false));
  }

  return (
    <>
      <Button type="button" size="sm" variant={initial || saleId ? "outline" : "gold"} onClick={() => setOpen(true)}>{buttonLabel}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? "Edit lot" : saleId ? "Stones received" : "Add a lot"}>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="lot-name">Name</Label>
            <Input id="lot-name" name="name" required maxLength={200} defaultValue={initial?.name} placeholder="E.g. Ratnapura mixed sapphires" />
          </div>
          <div>
            <Label htmlFor="lot-amount">{received ? "Agreed value (optional)" : "Amount paid"}</Label>
            <Input id="lot-amount" name="amount" type="number" min="0" step="0.01" defaultValue={initial?.amount || ""} placeholder="0" />
          </div>
          {!initial && !saleId && (
            <div>
              <Label htmlFor="lot-currency">Currency</Label>
              <Select id="lot-currency" name="currency" defaultValue="LKR">
                <option value="LKR">Rupees (LKR)</option>
                <option value="USD">Dollars (USD)</option>
              </Select>
            </div>
          )}
          <div>
            <Label htmlFor="lot-estimate">Estimated value (optional)</Label>
            <Input id="lot-estimate" name="estimatedValue" type="number" min="0" step="0.01" defaultValue={initial?.estimatedValue ?? ""} />
            <FieldHint>What you think the whole lot is worth. For reference, not counted in profit.</FieldHint>
          </div>
          <div>
            <Label htmlFor="lot-quantity">Pieces (optional)</Label>
            <Input id="lot-quantity" name="quantity" type="number" min="1" step="1" defaultValue={initial?.quantity ?? ""} />
          </div>
          <div>
            <Label htmlFor="lot-date">{received ? "Date received" : "Date bought"}</Label>
            <Input id="lot-date" name="acquiredAt" type="date" required defaultValue={initial?.acquiredAt ?? today} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="lot-note">Note (optional)</Label>
            <Textarea id="lot-note" name="note" defaultValue={initial?.note ?? ""} />
            {!initial && !saleId && <FieldHint>Travel, commission and other costs go on the lot&apos;s own page once it&apos;s saved.</FieldHint>}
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

/** Finds a gem or jewelry piece that's already listed and puts it in the lot. */
export function AttachListing({ lotId }: { lotId: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchListingsForLot>> | null>(null);
  const [searching, startSearch] = useTransition();
  const { run, error, pending } = useLedgerAction();

  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          startSearch(async () => setResults(await searchListingsForLot(query)));
        }}
      >
        <Input aria-label="Find a listed item" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a listed item by name or number..." />
        <Button type="submit" size="sm" variant="outline" disabled={searching || query.trim().length < 2}>{searching ? "..." : "Find"}</Button>
      </form>
      {results && (
        <ul className="mt-2 divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {results.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm text-charcoal">
              {r.label}
              <button type="button" disabled={pending} className="shrink-0 text-xs text-gold-deep underline" onClick={() => run(() => setListingLotAction(r.type, r.id, lotId), () => setResults(null))}>
                Add to lot
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-2 text-sm text-charcoal/60">Nothing found that isn&apos;t already in a lot.</li>}
        </ul>
      )}
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
