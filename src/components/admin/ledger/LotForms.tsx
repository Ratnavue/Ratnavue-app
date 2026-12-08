"use client";

import { useState } from "react";
import { addListingStonesAction, createLotAction, deleteStockItemAction, removeListingStonesAction, saveStockItemAction, searchListingsForLot, updateLotAction } from "@/actions/trade";
import { Input, Label, Select, Textarea, FieldError, FieldHint } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FirstPaymentFields, PAID_IN_FULL, firstPaymentInput } from "@/components/admin/ledger/Payments";
import { CurrencyFields } from "@/components/admin/ledger/CurrencyFields";
import { AddRow, DeleteButton, RemoveRow, UnitSelect, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { SHIPMENT_STAGES, SHIPMENT_STAGE_KEYS } from "@/lib/payments-shared";
import { formatQuantity, type StockUnit } from "@/lib/stock-shared";
import { useBusyTransition } from "@/lib/hooks/useBusy";

export interface LotInitial {
  id: string;
  name: string;
  note: string | null;
  /** As it was paid, in `currency`. */
  amount: number;
  currency: string;
  exchangeRate: number | null;
  estimatedValue: number | null;
  acquiredAt: string;
  received: boolean;
  supplierId: string | null;
  shipmentStage: string | null;
  trackingNo: string | null;
  expectedOn: string | null;
}

const NEW_SUPPLIER = "new";

const blankItem = { name: "", unit: "PCS", quantity: "", cost: "", estimatedValue: "" };

/** Opens the lot form: a new lot, stones received on a sale (`saleId`), or
 * an existing lot (`initial`). */
export function LotDialog({ today, initial, saleId, buttonLabel, latestRates = {}, suppliers = [], defaultSupplierId = "" }: {
  today: string;
  initial?: LotInitial;
  saleId?: string;
  buttonLabel: string;
  latestRates?: Record<string, number>;
  suppliers?: { id: string; label: string }[];
  defaultSupplierId?: string;
}) {
  const [supplierId, setSupplierId] = useState(initial?.supplierId ?? defaultSupplierId);
  const [payment, setPayment] = useState(PAID_IN_FULL);
  const [stage, setStage] = useState(initial?.shipmentStage ?? "");
  const unpaid = { currency: initial?.currency ?? "LKR", rate: String(initial?.exchangeRate ?? "") };
  const [amount, setAmount] = useState(String(initial?.amount || ""));
  const [paid, setPaid] = useState(unpaid);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([blankItem]);
  const { run, error, pending } = useLedgerAction();
  const received = !!saleId || !!initial?.received;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = formValues(e.currentTarget);
    const isNew = supplierId === NEW_SUPPLIER;
    const data = { ...v, amount: amount || 0, currency: paid.currency, exchangeRate: paid.rate, supplierId: isNew ? null : supplierId, shipmentStage: stage };
    // A lot of one kind of stone needn't be named twice.
    const filled = items.filter((i) => i.name.trim() || i.quantity).map((i) => ({ ...i, name: i.name.trim() || v.name }));
    run(() => (initial ? updateLotAction(initial.id, data) : createLotAction({ ...data, saleId, items: filled, payment: firstPaymentInput(payment), newSupplier: isNew ? { name: v.supplierName, phone: v.supplierPhone } : null })), () => {
      setOpen(false);
      setItems([blankItem]);
      if (!initial) {
        setAmount("");
        setPaid(unpaid);
        setPayment(PAID_IN_FULL);
        setStage("");
        setSupplierId(defaultSupplierId);
      }
    });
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
          {!received && (
            <div className="sm:col-span-2">
              <Label htmlFor="lot-supplier">Bought from (optional)</Label>
              <Select id="lot-supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Not recorded</option>
                {!initial && <option value={NEW_SUPPLIER}>+ New supplier</option>}
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </Select>
            </div>
          )}
          {supplierId === NEW_SUPPLIER && (
            <>
              <div>
                <Label htmlFor="lot-supplier-name">Supplier&apos;s name</Label>
                <Input id="lot-supplier-name" name="supplierName" required maxLength={200} />
              </div>
              <div>
                <Label htmlFor="lot-supplier-phone">Phone (optional)</Label>
                <Input id="lot-supplier-phone" name="supplierPhone" maxLength={50} />
              </div>
            </>
          )}
          <div>
            <Label htmlFor="lot-amount">{received ? "Agreed value (optional)" : payment.payInParts ? "Price agreed" : "Amount paid"}</Label>
            <Input id="lot-amount" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
          </div>
          {!received && <CurrencyFields id="lot" amount={amount} value={paid} onChange={setPaid} latestRates={latestRates} hint="Estimates, item costs and expenses on this lot are in rupees." />}
          {!received && !initial && <FirstPaymentFields id="lot" label="Payment" value={payment} onChange={setPayment} currency={paid.currency} />}
          <div>
            <Label htmlFor="lot-estimate">Estimated value (optional)</Label>
            <Input id="lot-estimate" name="estimatedValue" type="number" min="0" step="0.01" defaultValue={initial?.estimatedValue ?? ""} />
            <FieldHint>What you think the whole lot is worth. For reference, not counted in profit.</FieldHint>
          </div>
          <div>
            <Label htmlFor="lot-date">{received ? "Date received" : "Date bought"}</Label>
            <Input id="lot-date" name="acquiredAt" type="date" required defaultValue={initial?.acquiredAt ?? today} />
          </div>
          {!initial && (
            <div className="sm:col-span-2">
              <p className="text-xs font-medium uppercase tracking-wide text-charcoal/70">What&apos;s in it</p>
              <FieldHint>One line for each kind of stone, in pieces or carats. Cost and estimate are optional and for the whole line. Leave the cost blank to share the lot&apos;s amount between the lines.</FieldHint>
              <div className="mt-3 space-y-4">
                {items.map((row, i) => {
                  const set = (patch: Partial<typeof blankItem>) => setItems(items.map((r, j) => (j === i ? { ...r, ...patch } : r)));
                  return (
                    <div key={i} className="grid grid-cols-2 items-center gap-2">
                      <div className="col-span-2 flex items-center gap-1">
                        <Input aria-label={`Stones ${i + 1}`} maxLength={200} value={row.name} onChange={(e) => set({ name: e.target.value })} placeholder="E.g. Blue sapphire, heated" />
                        <RemoveRow onClick={() => setItems(items.filter((_, j) => j !== i))} />
                      </div>
                      <Input aria-label={`Quantity ${i + 1}`} type="number" min="0" step={row.unit === "CT" ? "any" : "1"} required={!!row.name.trim()} value={row.quantity} onChange={(e) => set({ quantity: e.target.value })} placeholder="Quantity" />
                      <UnitSelect value={row.unit} onChange={(unit) => set({ unit })} />
                      <Input aria-label={`Cost ${i + 1}`} type="number" min="0" step="0.01" value={row.cost} onChange={(e) => set({ cost: e.target.value })} placeholder="Cost" />
                      <Input aria-label={`Estimate ${i + 1}`} type="number" min="0" step="0.01" value={row.estimatedValue} onChange={(e) => set({ estimatedValue: e.target.value })} placeholder="Estimate" />
                    </div>
                  );
                })}
              </div>
              <AddRow onClick={() => setItems([...items, blankItem])}>Add another kind of stone</AddRow>
            </div>
          )}
          {!received && (
            <>
              <div className="sm:col-span-2">
                <Label htmlFor="lot-stage">Shipment (optional)</Label>
                <Select id="lot-stage" value={stage} onChange={(e) => setStage(e.target.value)}>
                  <option value="">Not shipped, I have it</option>
                  {SHIPMENT_STAGE_KEYS.map((k) => <option key={k} value={k}>{SHIPMENT_STAGES[k]}</option>)}
                </Select>
              </div>
              {stage && (
                <>
                  <div>
                    <Label htmlFor="lot-tracking">Tracking no. (optional)</Label>
                    <Input id="lot-tracking" name="trackingNo" maxLength={100} defaultValue={initial?.trackingNo ?? ""} />
                  </div>
                  <div>
                    <Label htmlFor="lot-expected">Expected on (optional)</Label>
                    <Input id="lot-expected" name="expectedOn" type="date" defaultValue={initial?.expectedOn ?? ""} />
                  </div>
                </>
              )}
            </>
          )}
          <div className="sm:col-span-2">
            <Label htmlFor="lot-note">Note (optional)</Label>
            <Textarea id="lot-note" name="note" defaultValue={initial?.note ?? ""} />
            {!initial && !saleId && <FieldHint>Shipping, customs, travel and other costs go on the lot&apos;s own page once it&apos;s saved.</FieldHint>}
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

export interface StockItemInitial {
  id: string;
  name: string;
  unit: StockUnit;
  quantity: number;
  cost: number | null;
  estimatedValue: number | null;
  /** Already taken: the unit can't change and the quantity can't go below it. */
  used: number;
}

/** Adds one kind of stone to a lot, or (`initial`) edits one. */
export function StockItemDialog({ lotId, currency, initial }: { lotId: string; currency: string; initial?: StockItemInitial }) {
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState<string>(initial?.unit ?? "PCS");
  const { run, error, pending } = useLedgerAction();
  const used = initial?.used ?? 0;

  return (
    <>
      {initial ? (
        <button type="button" className="text-xs text-gold-deep underline" onClick={() => setOpen(true)}>Edit</button>
      ) : (
        <Button type="button" size="sm" variant="gold" onClick={() => setOpen(true)}>Add stones</Button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? "Edit stones" : "Add stones to this lot"}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => saveStockItemAction(lotId, initial?.id ?? null, { ...v, unit }), () => setOpen(false));
          }}
        >
          <div className="sm:col-span-2">
            <Label htmlFor="item-name">Stones</Label>
            <Input id="item-name" name="name" required maxLength={200} defaultValue={initial?.name} placeholder="E.g. Blue sapphire, heated" />
            <FieldHint>Use the same name in every lot for the same kind of stone, so its best sale price is found.</FieldHint>
          </div>
          <div>
            <Label htmlFor="item-quantity">Quantity in the lot</Label>
            <Input id="item-quantity" name="quantity" type="number" min="0" step={unit === "CT" ? "any" : "1"} required defaultValue={initial?.quantity ?? ""} />
            {initial && used > 0 && <FieldHint>{`The full amount, including the ${formatQuantity(used, initial.unit)} already used.`}</FieldHint>}
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-charcoal/70">Counted in</p>
            {used > 0 ? <p className="py-2.5 text-sm text-charcoal">{unit === "CT" ? "Carats" : "Pieces"}</p> : <UnitSelect value={unit} onChange={setUnit} />}
          </div>
          <div>
            <Label htmlFor="item-cost">{`Cost of all of it (${currency}, optional)`}</Label>
            <Input id="item-cost" name="cost" type="number" min="0" step="0.01" defaultValue={initial?.cost ?? ""} />
            <FieldHint>Its part of the lot&apos;s amount. Left blank, the amount is shared between the stones.</FieldHint>
          </div>
          <div>
            <Label htmlFor="item-estimate">{`Estimated value of all of it (${currency}, optional)`}</Label>
            <Input id="item-estimate" name="estimatedValue" type="number" min="0" step="0.01" defaultValue={initial?.estimatedValue ?? ""} />
            <FieldHint>Used as the predicted cost until some of these have sold.</FieldHint>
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

export function DeleteStockItem({ id, name }: { id: string; name: string }) {
  return <DeleteButton action={() => deleteStockItemAction(id)} message={`Delete "${name}" from this lot? You can restore it from the recycle bin for 30 days.`} />;
}

export function RemoveListingStones({ useId, name }: { useId: string; name: string }) {
  return <DeleteButton action={() => removeListingStonesAction(useId)} message={`Put the stones in "${name}" back in this lot? The listing stays, but its cost price no longer includes them.`} label="Remove" />;
}

/** Records that something already listed is made with stones from this lot. */
export function AttachListing({ items }: { items: { id: string; name: string; unit: StockUnit; left: number }[] }) {
  const [itemId, setItemId] = useState(items.length === 1 ? items[0].id : "");
  const [quantity, setQuantity] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchListingsForLot>> | null>(null);
  const [searching, startSearch] = useBusyTransition();
  const { run, error, pending } = useLedgerAction();
  const item = items.find((i) => i.id === itemId);
  if (items.length === 0) return null;

  return (
    <div>
      <p className="mb-2 text-sm text-charcoal/75">Already listed something made with these stones? Say what it used, then find it.</p>
      <form
        className="grid gap-2 sm:grid-cols-[1fr_7rem_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          startSearch(async () => setResults(await searchListingsForLot(query)));
        }}
      >
        <Select aria-label="Stones used" placeholder="Choose the stones" value={itemId} onChange={(e) => setItemId(e.target.value)}>
          {items.map((i) => <option key={i.id} value={i.id}>{`${i.name} (${formatQuantity(i.left, i.unit)} left)`}</option>)}
        </Select>
        <Input aria-label="Quantity used" type="number" min="0" step={item?.unit === "CT" ? "any" : "1"} value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder={item?.unit === "CT" ? "Carats" : "Pieces"} />
        <Input aria-label="Find a listed item" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Listing name or number..." />
        <Button type="submit" size="sm" variant="outline" disabled={searching || query.trim().length < 2}>{searching ? "..." : "Find"}</Button>
      </form>
      {results && (
        <ul className="mt-2 divide-y divide-border-subtle rounded-lg border border-border-subtle">
          {results.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm text-charcoal">
              {r.label}
              <button
                type="button"
                disabled={pending}
                className="shrink-0 text-xs text-gold-deep underline"
                onClick={() =>
                  run(() => addListingStonesAction(itemId, r.type, r.id, quantity), () => {
                    setResults(null);
                    setQuantity("");
                  })
                }
              >
                Uses these stones
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-2 text-sm text-charcoal/65">Nothing found.</li>}
        </ul>
      )}
      <p className="mt-2 text-xs text-charcoal/65">The listing&apos;s cost price is then worked out from this lot, plus its own cost breakdown.</p>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
