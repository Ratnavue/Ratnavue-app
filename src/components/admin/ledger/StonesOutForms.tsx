"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { deleteOutAction, markBackAction, sendOutAction, updateOutAction } from "@/actions/stones-out";
import { searchListingsForLot } from "@/actions/trade";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { formatQuantity, type StockUnit } from "@/lib/stock-shared";
import { OUT_PURPOSE_KEYS } from "@/lib/stones-out-shared";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { PhoneField } from "@/components/admin/PhoneField";

export interface OutChoice {
  id: string;
  label: string;
  unit: StockUnit;
  /** In the lot and not out already. */
  free: number;
}

export interface OutInitial {
  id: string;
  what: string;
  purpose: string;
  holder: string;
  phone: string | null;
  sentOn: string;
  dueOn: string | null;
  note: string | null;
}

type Listing = Awaited<ReturnType<typeof searchListingsForLot>>[number];

/** Records stones going out, or (`initial`) corrects the details. */
export function SendOutDialog({ stones = [], holders, today, initial }: { stones?: OutChoice[]; holders: string[]; today: string; initial?: OutInitial }) {
  const [open, setOpen] = useState(false);
  const [purpose, setPurpose] = useState(initial?.purpose ?? "cutting");
  const [from, setFrom] = useState(stones.length > 0 ? "lot" : "listing");
  const [itemId, setItemId] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Listing[] | null>(null);
  const [listing, setListing] = useState<Listing | null>(null);
  const [searching, startSearch] = useBusyTransition();
  const { run, error, pending } = useLedgerAction();
  const t = useTranslations("admin.ledger.out");
  const tCommon = useTranslations("admin.common");
  const item = stones.find((s) => s.id === itemId);

  function show() {
    setItemId("");
    setListing(null);
    setResults(null);
    setQuery("");
    setOpen(true);
  }

  return (
    <>
      {initial ? <button type="button" className="text-xs text-gold-deep underline" onClick={() => setOpen(true)}>{t("edit")}</button> : <Button type="button" size="sm" variant="gold" onClick={show}>{t("send")}</Button>}
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? t("editTitle", { what: initial.what }) : t("send")}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const { quantity, ...v } = formValues(e.currentTarget);
            const what = from === "lot" ? { type: "stones", id: itemId, quantity } : { type: listing?.type, id: listing?.id };
            run(() => (initial ? updateOutAction(initial.id, { ...v, purpose }) : sendOutAction({ ...v, purpose, what })), () => setOpen(false));
          }}
        >
          {!initial && (
            <>
              {stones.length > 0 && (
                <div className="sm:col-span-2">
                  <Label htmlFor="out-from">{t("what")}</Label>
                  <Select id="out-from" value={from} onChange={(e) => setFrom(e.target.value)}>
                    <option value="lot">{t("fromLot")}</option>
                    <option value="listing">{t("fromListing")}</option>
                  </Select>
                </div>
              )}
              {from === "lot" ? (
                <>
                  <div>
                    <Label htmlFor="out-item">{t("stones")}</Label>
                    <Select id="out-item" placeholder={t("chooseStones")} value={itemId} onChange={(e) => setItemId(e.target.value)}>
                      {stones.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="out-quantity">{item?.unit === "CT" ? t("carats") : item ? t("pieces") : t("quantity")}</Label>
                    <Input id="out-quantity" name="quantity" type="number" min="0" max={item?.free} step={item?.unit === "CT" ? "any" : "1"} required />
                    {item && <FieldHint>{t("available", { quantity: formatQuantity(item.free, item.unit) })}</FieldHint>}
                  </div>
                </>
              ) : (
                <div className="sm:col-span-2">
                  <Label htmlFor="out-listing">{t("listing")}</Label>
                  {listing ? (
                    <p className="flex flex-wrap items-baseline gap-3 text-sm text-charcoal">{listing.label}<button type="button" className="text-xs text-gold-deep underline" onClick={() => setListing(null)}>{t("change")}</button></p>
                  ) : (
                    <>
                      <div className="flex gap-2">
                        <Input id="out-listing" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("findPlaceholder")} />
                        <Button type="button" size="sm" variant="outline" disabled={searching || query.trim().length < 2} onClick={() => startSearch(async () => setResults(await searchListingsForLot(query)))}>{searching ? "..." : t("find")}</Button>
                      </div>
                      {results && (
                        <ul className="mt-2 divide-y divide-border-subtle rounded-lg border border-border-subtle">
                          {results.map((r) => <li key={r.id}><button type="button" className="w-full px-3 py-2 text-left text-sm text-charcoal hover:bg-ivory-soft" onClick={() => setListing(r)}>{r.label}</button></li>)}
                          {results.length === 0 && <li className="px-3 py-2 text-sm text-charcoal/65">{t("nothingFound")}</li>}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          )}
          <div className="sm:col-span-2">
            <Label htmlFor="out-purpose">{t("why")}</Label>
            <Select id="out-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
              {OUT_PURPOSE_KEYS.map((k) => <option key={k} value={k}>{t(`purpose.${k}`)}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="out-holder">{t("holder")}</Label>
            <Input id="out-holder" name="holder" required maxLength={200} list="out-holders" autoComplete="off" defaultValue={initial?.holder} />
            <datalist id="out-holders">{holders.map((h) => <option key={h} value={h} />)}</datalist>
          </div>
          <div>
            <Label htmlFor="out-phone">{t("phone")}</Label>
            <PhoneField id="out-phone" name="phone" defaultValue={initial?.phone} />
          </div>
          <div>
            <Label htmlFor="out-sent">{t("givenOn")}</Label>
            <Input id="out-sent" name="sentOn" type="date" required defaultValue={initial?.sentOn ?? today} />
          </div>
          <div>
            <Label htmlFor="out-due">{t("dueBack")}</Label>
            <Input id="out-due" name="dueOn" type="date" defaultValue={initial?.dueOn ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="out-note">{t("note")}</Label>
            <Textarea id="out-note" name="note" maxLength={2000} defaultValue={initial?.note ?? ""} placeholder={t("notePlaceholder")} />
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending || (!initial && (from === "lot" ? !itemId : !listing))}>{pending ? tCommon("saving") : tCommon("save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function MarkBackDialog({ id, what, today }: { id: string; what: string; today: string }) {
  const [open, setOpen] = useState(false);
  const { run, error, pending } = useLedgerAction();
  const t = useTranslations("admin.ledger.out");
  const tCommon = useTranslations("admin.common");
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>{t("cameBack")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("cameBackTitle")}>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => markBackAction(id, v), () => setOpen(false));
          }}
        >
          <p className="text-sm text-charcoal">{what}</p>
          <div>
            <Label htmlFor="back-on">{t("date")}</Label>
            <Input id="back-on" name="backOn" type="date" required defaultValue={today} />
          </div>
          <div>
            <Label htmlFor="back-note">{t("note")}</Label>
            <Textarea id="back-note" name="backNote" maxLength={2000} placeholder={t("backNotePlaceholder")} />
            <FieldHint>{t("backHint")}</FieldHint>
          </div>
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? tCommon("saving") : tCommon("save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function DeleteOut({ id, what }: { id: string; what: string }) {
  const t = useTranslations("admin.ledger.out");
  return <DeleteButton action={() => deleteOutAction(id)} message={t("deleteConfirm", { what })} />;
}
