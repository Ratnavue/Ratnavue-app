"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { addListingStonesAction, createLotAction, deleteStockItemAction, removeListingStonesAction, saveStockItemAction, searchListingsForLot, updateLotAction } from "@/actions/trade";
import { Input, Label, Select, Textarea, FieldError, FieldHint } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FirstPaymentFields, PAID_IN_FULL, firstPaymentInput } from "@/components/admin/ledger/Payments";
import { CurrencyFields } from "@/components/admin/ledger/CurrencyFields";
import { AddRow, DeleteButton, RemoveRow, UnitSelect, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { SHIPMENT_STAGE_KEYS } from "@/lib/payments-shared";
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
  const t = useTranslations("admin.ledger.lotForm");
  const tc = useTranslations("admin.ledger.common");
  const tCommon = useTranslations("admin.common");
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
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? t("editLot") : saleId ? t("stonesReceived") : t("addLot")}>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="lot-name">{t("name")}</Label>
            <Input id="lot-name" name="name" required maxLength={200} defaultValue={initial?.name} placeholder={t("namePlaceholder")} />
          </div>
          {!received && (
            <div className="sm:col-span-2">
              <Label htmlFor="lot-supplier">{t("boughtFrom")}</Label>
              <Select id="lot-supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">{t("notRecorded")}</option>
                {!initial && <option value={NEW_SUPPLIER}>{t("newSupplier")}</option>}
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </Select>
            </div>
          )}
          {supplierId === NEW_SUPPLIER && (
            <>
              <div>
                <Label htmlFor="lot-supplier-name">{t("supplierName")}</Label>
                <Input id="lot-supplier-name" name="supplierName" required maxLength={200} />
              </div>
              <div>
                <Label htmlFor="lot-supplier-phone">{t("phone")}</Label>
                <Input id="lot-supplier-phone" name="supplierPhone" maxLength={50} />
              </div>
            </>
          )}
          <div>
            <Label htmlFor="lot-amount">{received ? t("agreedValue") : payment.payInParts ? t("priceAgreed") : t("amountPaid")}</Label>
            <Input id="lot-amount" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
          </div>
          {!received && <CurrencyFields id="lot" amount={amount} value={paid} onChange={setPaid} latestRates={latestRates} hint={t("rupeesHint")} />}
          {!received && !initial && <FirstPaymentFields id="lot" label={t("payment")} value={payment} onChange={setPayment} currency={paid.currency} />}
          <div>
            <Label htmlFor="lot-estimate">{t("estimate")}</Label>
            <Input id="lot-estimate" name="estimatedValue" type="number" min="0" step="0.01" defaultValue={initial?.estimatedValue ?? ""} />
            <FieldHint>{t("estimateHint")}</FieldHint>
          </div>
          <div>
            <Label htmlFor="lot-date">{received ? t("dateReceived") : t("dateBought")}</Label>
            <Input id="lot-date" name="acquiredAt" type="date" required defaultValue={initial?.acquiredAt ?? today} />
          </div>
          {!initial && (
            <div className="sm:col-span-2">
              <p className="text-xs font-medium uppercase tracking-wide text-charcoal/70">{t("contents")}</p>
              <FieldHint>{t("contentsHint")}</FieldHint>
              <div className="mt-3 space-y-4">
                {items.map((row, i) => {
                  const set = (patch: Partial<typeof blankItem>) => setItems(items.map((r, j) => (j === i ? { ...r, ...patch } : r)));
                  return (
                    <div key={i} className="grid grid-cols-2 items-center gap-2">
                      <div className="col-span-2 flex items-center gap-1">
                        <Input aria-label={t("stonesN", { n: i + 1 })} maxLength={200} value={row.name} onChange={(e) => set({ name: e.target.value })} placeholder={t("stonesPlaceholder")} />
                        <RemoveRow onClick={() => setItems(items.filter((_, j) => j !== i))} />
                      </div>
                      <Input aria-label={t("quantityN", { n: i + 1 })} type="number" min="0" step={row.unit === "CT" ? "any" : "1"} required={!!row.name.trim()} value={row.quantity} onChange={(e) => set({ quantity: e.target.value })} placeholder={t("quantity")} />
                      <UnitSelect value={row.unit} onChange={(unit) => set({ unit })} />
                      <Input aria-label={t("costN", { n: i + 1 })} type="number" min="0" step="0.01" value={row.cost} onChange={(e) => set({ cost: e.target.value })} placeholder={t("cost")} />
                      <Input aria-label={t("estimateN", { n: i + 1 })} type="number" min="0" step="0.01" value={row.estimatedValue} onChange={(e) => set({ estimatedValue: e.target.value })} placeholder={t("estimateShort")} />
                    </div>
                  );
                })}
              </div>
              <AddRow onClick={() => setItems([...items, blankItem])}>{t("addKind")}</AddRow>
            </div>
          )}
          {!received && (
            <>
              <div className="sm:col-span-2">
                <Label htmlFor="lot-stage">{t("shipment")}</Label>
                <Select id="lot-stage" value={stage} onChange={(e) => setStage(e.target.value)}>
                  <option value="">{t("notShipped")}</option>
                  {SHIPMENT_STAGE_KEYS.map((k) => <option key={k} value={k}>{tc(`stage.${k}`)}</option>)}
                </Select>
              </div>
              {stage && (
                <>
                  <div>
                    <Label htmlFor="lot-tracking">{t("tracking")}</Label>
                    <Input id="lot-tracking" name="trackingNo" maxLength={100} defaultValue={initial?.trackingNo ?? ""} />
                  </div>
                  <div>
                    <Label htmlFor="lot-expected">{t("expected")}</Label>
                    <Input id="lot-expected" name="expectedOn" type="date" defaultValue={initial?.expectedOn ?? ""} />
                  </div>
                </>
              )}
            </>
          )}
          <div className="sm:col-span-2">
            <Label htmlFor="lot-note">{t("note")}</Label>
            <Textarea id="lot-note" name="note" defaultValue={initial?.note ?? ""} />
            {!initial && !saleId && <FieldHint>{t("noteHint")}</FieldHint>}
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? tCommon("saving") : tCommon("save")}</Button>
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
  const t = useTranslations("admin.ledger.lotForm");
  const tCommon = useTranslations("admin.common");
  const used = initial?.used ?? 0;

  return (
    <>
      {initial ? (
        <button type="button" className="text-xs text-gold-deep underline" onClick={() => setOpen(true)}>{t("edit")}</button>
      ) : (
        <Button type="button" size="sm" variant="gold" onClick={() => setOpen(true)}>{t("addStones")}</Button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? t("editStones") : t("addStonesTitle")}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => saveStockItemAction(lotId, initial?.id ?? null, { ...v, unit }), () => setOpen(false));
          }}
        >
          <div className="sm:col-span-2">
            <Label htmlFor="item-name">{t("stones")}</Label>
            <Input id="item-name" name="name" required maxLength={200} defaultValue={initial?.name} placeholder={t("stonesPlaceholder")} />
            <FieldHint>{t("sameNameHint")}</FieldHint>
          </div>
          <div>
            <Label htmlFor="item-quantity">{t("quantityInLot")}</Label>
            <Input id="item-quantity" name="quantity" type="number" min="0" step={unit === "CT" ? "any" : "1"} required defaultValue={initial?.quantity ?? ""} />
            {initial && used > 0 && <FieldHint>{t("fullAmount", { used: formatQuantity(used, initial.unit) })}</FieldHint>}
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-charcoal/70">{t("countedIn")}</p>
            {used > 0 ? <p className="py-2.5 text-sm text-charcoal">{unit === "CT" ? t("carats") : t("pieces")}</p> : <UnitSelect value={unit} onChange={setUnit} />}
          </div>
          <div>
            <Label htmlFor="item-cost">{t("itemCost", { currency })}</Label>
            <Input id="item-cost" name="cost" type="number" min="0" step="0.01" defaultValue={initial?.cost ?? ""} />
            <FieldHint>{t("itemCostHint")}</FieldHint>
          </div>
          <div>
            <Label htmlFor="item-estimate">{t("itemEstimate", { currency })}</Label>
            <Input id="item-estimate" name="estimatedValue" type="number" min="0" step="0.01" defaultValue={initial?.estimatedValue ?? ""} />
            <FieldHint>{t("itemEstimateHint")}</FieldHint>
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? tCommon("saving") : tCommon("save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function DeleteStockItem({ id, name }: { id: string; name: string }) {
  const t = useTranslations("admin.ledger.lotForm");
  return <DeleteButton action={() => deleteStockItemAction(id)} message={t("deleteItemConfirm", { name })} />;
}

export function RemoveListingStones({ useId, name }: { useId: string; name: string }) {
  const t = useTranslations("admin.ledger.lotForm");
  return <DeleteButton action={() => removeListingStonesAction(useId)} message={t("removeListingConfirm", { name })} label={t("remove")} />;
}

/** Records that something already listed is made with stones from this lot. */
export function AttachListing({ items }: { items: { id: string; name: string; unit: StockUnit; left: number }[] }) {
  const [itemId, setItemId] = useState(items.length === 1 ? items[0].id : "");
  const [quantity, setQuantity] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchListingsForLot>> | null>(null);
  const [searching, startSearch] = useBusyTransition();
  const { run, error, pending } = useLedgerAction();
  const t = useTranslations("admin.ledger.lotForm");
  const item = items.find((i) => i.id === itemId);
  if (items.length === 0) return null;

  return (
    <div>
      <p className="mb-2 text-sm text-charcoal/75">{t("attachIntro")}</p>
      <form
        className="grid gap-2 sm:grid-cols-[1fr_7rem_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          startSearch(async () => setResults(await searchListingsForLot(query)));
        }}
      >
        <Select aria-label={t("stonesUsed")} placeholder={t("chooseStones")} value={itemId} onChange={(e) => setItemId(e.target.value)}>
          {items.map((i) => <option key={i.id} value={i.id}>{t("itemLeft", { name: i.name, left: formatQuantity(i.left, i.unit) })}</option>)}
        </Select>
        <Input aria-label={t("quantityUsed")} type="number" min="0" step={item?.unit === "CT" ? "any" : "1"} value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder={item?.unit === "CT" ? t("carats") : t("pieces")} />
        <Input aria-label={t("findListing")} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("findPlaceholder")} />
        <Button type="submit" size="sm" variant="outline" disabled={searching || query.trim().length < 2}>{searching ? "..." : t("find")}</Button>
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
                {t("usesStones")}
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-2 text-sm text-charcoal/65">{t("nothingFound")}</li>}
        </ul>
      )}
      <p className="mt-2 text-xs text-charcoal/65">{t("attachHint")}</p>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
