"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { saveExternalRequestAction } from "@/actions/external-buyers";
import { AddRow, useLedgerAction } from "@/components/admin/ledger/shared";
import { useWords } from "@/components/admin/external-buyers/useWords";
import { Button, LinkButton } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/Field";
import { SupplierMatches } from "@/components/admin/external-buyers/SupplierMatches";
import { supplierMatchTabs, type MatchSupplier } from "@/lib/supplier-match";
import { COMMON_CURRENCIES, HEAT_OPTIONS, REQUEST_STATUSES } from "@/lib/external-buyers-shared";

export interface RequestLine {
  variety: string;
  amount: string;
  unit: string;
  shape: string;
  clarity: string;
  /** Carats each, for pieces; "" when not given. */
  pieceWeight: string;
  /** "HEATED", "UNHEATED" or "" for either. */
  heat: string;
}

export interface RequestInitial {
  id: string;
  title: string | null;
  openedOn: string;
  status: string;
  budget: string;
  budgetCurrency: string;
  note: string | null;
  items: RequestLine[];
}

const emptyLine = (): RequestLine => ({ variety: "", amount: "", unit: "CT", shape: "", clarity: "", pieceWeight: "", heat: "" });

/** What a buyer wants: one line per variety, then the budget and the date it opened.
 * Variety, shape and clarity suggest the master data but take anything. */
export function RequestForm({
  buyerId,
  initial,
  today,
  suggestions,
  cancelHref,
  matchData,
}: {
  buyerId: string;
  initial?: RequestInitial;
  today: string;
  suggestions: { varieties: string[]; shapes: string[]; clarities: string[] };
  cancelHref: string;
  /** For the live supplier suggestions under the items; contacts and supplier links for admins only. */
  matchData?: { suppliers: MatchSupplier[]; contacts: Record<string, { whatsapp: string | null; email: string | null }> | null; linkSuppliers: boolean };
}) {
  const t = useTranslations("externalBuyers");
  const { run, error, pending } = useLedgerAction(useWords());
  const [lines, setLines] = useState<RequestLine[]>(initial?.items.length ? initial.items : [emptyLine()]);

  // Who could fill it, worked out again as the items are typed (deferred, so typing stays quick).
  const typed = useDeferredValue(lines);
  const requestId = initial?.id ?? "";
  const matchTabs = useMemo(
    () =>
      matchData
        ? supplierMatchTabs(
            typed.map((l, i) => ({
              id: String(i),
              variety: l.variety,
              amount: Number(l.amount) || 0,
              unit: l.unit === "PCS" ? "PCS" : "CT",
              pieceWeight: l.pieceWeight ? Number(l.pieceWeight) || null : null,
              shape: l.shape.trim() || null,
              clarity: l.clarity.trim() || null,
              heat: l.heat === "HEATED" || l.heat === "UNHEATED" ? l.heat : null,
            })),
            matchData.suppliers,
            matchData.contacts,
            requestId,
            6,
          )
        : [],
    [typed, matchData, requestId],
  );

  function setLine(index: number, patch: Partial<RequestLine>) {
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const value = (name: string) => String(data.get(name) ?? "");
        run(() =>
          saveExternalRequestAction(initial?.id ?? null, buyerId, {
            title: value("title"),
            openedOn: value("openedOn"),
            status: value("status") || "OPEN",
            budget: value("budget"),
            budgetCurrency: value("budgetCurrency"),
            note: value("note"),
            items: lines,
          }),
        );
      }}
    >
      <section className="rounded-xl border border-border-subtle bg-surface p-5">
        <h2 className="font-serif text-xl text-charcoal">{t("requestForm.whatTheyWant")}</h2>
        <div className="mt-4 space-y-4">
          {lines.map((line, i) => (
            <div key={i} className="grid items-end gap-3 rounded-lg border border-border-subtle/70 p-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_6rem_1.2fr_1.5fr_1.5fr_8rem_auto]">
              <div>
                <Label htmlFor={`line-variety-${i}`}>{t("requestForm.variety")}</Label>
                <Input id={`line-variety-${i}`} required maxLength={100} list="eb-varieties" autoComplete="off" value={line.variety} onChange={(e) => setLine(i, { variety: e.target.value })} placeholder={t("requestForm.varietyPlaceholder")} />
              </div>
              <div>
                <Label htmlFor={`line-amount-${i}`}>{t("requestForm.amount")}</Label>
                <Input id={`line-amount-${i}`} required type="number" inputMode="decimal" min="0.01" step="0.01" value={line.amount} onChange={(e) => setLine(i, { amount: e.target.value })} />
              </div>
              <div>
                <span className="mb-1 block text-sm text-charcoal/80" aria-hidden>{t("requestForm.unit")}</span>
                <Select aria-label={t("requestForm.unit")} value={line.unit} onChange={(e) => setLine(i, { unit: e.target.value })}>
                  <option value="PCS">{t("requestForm.unitPcs")}</option>
                  <option value="CT">{t("requestForm.unitCt")}</option>
                </Select>
              </div>
              {line.unit === "PCS" ? (
                <div>
                  <Label htmlFor={`line-weight-${i}`}>{t("requestForm.pieceWeight")}</Label>
                  <Input id={`line-weight-${i}`} type="number" inputMode="decimal" min="0.01" step="0.01" value={line.pieceWeight} onChange={(e) => setLine(i, { pieceWeight: e.target.value })} placeholder={t("requestForm.pieceWeightPlaceholder")} />
                </div>
              ) : <span className="hidden lg:block" />}
              <div>
                <Label htmlFor={`line-shape-${i}`}>{t("requestForm.shape")}</Label>
                <Input id={`line-shape-${i}`} maxLength={100} list="eb-shapes" autoComplete="off" value={line.shape} onChange={(e) => setLine(i, { shape: e.target.value })} />
              </div>
              <div>
                <Label htmlFor={`line-clarity-${i}`}>{t("requestForm.clarity")}</Label>
                <Input id={`line-clarity-${i}`} maxLength={100} list="eb-clarities" autoComplete="off" value={line.clarity} onChange={(e) => setLine(i, { clarity: e.target.value })} />
              </div>
              <div>
                <Label htmlFor={`line-heat-${i}`}>{t("requestForm.heat")}</Label>
                <Select id={`line-heat-${i}`} value={line.heat} onChange={(e) => setLine(i, { heat: e.target.value })}>
                  <option value="">{t("requestForm.heatAny")}</option>
                  {HEAT_OPTIONS.map((h) => <option key={h} value={h}>{t(`heat.${h}`)}</option>)}
                </Select>
              </div>
              {lines.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setLines((prev) => prev.filter((_, j) => j !== i))}
                  aria-label={t("requestForm.removeLine")}
                  className="justify-self-start rounded p-2.5 text-charcoal/50 hover:bg-charcoal/10 hover:text-red-700"
                >
                  <X size={16} />
                </button>
              ) : <span />}
            </div>
          ))}
        </div>
        <AddRow onClick={() => setLines((prev) => [...prev, emptyLine()])}>{t("requestForm.addVariety")}</AddRow>
        <datalist id="eb-varieties">{suggestions.varieties.map((v) => <option key={v} value={v} />)}</datalist>
        <datalist id="eb-shapes">{suggestions.shapes.map((v) => <option key={v} value={v} />)}</datalist>
        <datalist id="eb-clarities">{suggestions.clarities.map((v) => <option key={v} value={v} />)}</datalist>
      </section>

      {matchData && matchTabs.length > 0 && <SupplierMatches tabs={matchTabs} linkSuppliers={matchData.linkSuppliers} />}

      <section className="grid gap-4 rounded-xl border border-border-subtle bg-surface p-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="req-title">{t("requestForm.title")}</Label>
          <Input id="req-title" name="title" maxLength={200} defaultValue={initial?.title ?? ""} placeholder={t("requestForm.titlePlaceholder")} />
        </div>
        <div>
          <Label htmlFor="req-opened">{t("requestForm.openedOn")}</Label>
          <Input id="req-opened" name="openedOn" type="date" required defaultValue={initial?.openedOn ?? today} />
        </div>
        {initial && (
          <div>
            <Label htmlFor="req-status">{t("requestForm.status")}</Label>
            <Select id="req-status" name="status" defaultValue={initial.status}>
              {REQUEST_STATUSES.map((s) => <option key={s} value={s}>{t(`requestStatus.${s}`)}</option>)}
            </Select>
          </div>
        )}
        <div>
          <Label htmlFor="req-budget">{t("requestForm.budget")}</Label>
          <Input id="req-budget" name="budget" type="number" inputMode="decimal" min="0.01" step="0.01" defaultValue={initial?.budget ?? ""} />
          <FieldHint>{t("requestForm.budgetHint")}</FieldHint>
        </div>
        <div>
          <Label htmlFor="req-currency">{t("common.currency")}</Label>
          <Input id="req-currency" name="budgetCurrency" required maxLength={3} list="eb-currencies" autoComplete="off" defaultValue={initial?.budgetCurrency ?? "USD"} className="uppercase" />
          <datalist id="eb-currencies">{COMMON_CURRENCIES.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="req-note">{t("common.noteOptional")}</Label>
          <Textarea id="req-note" name="note" maxLength={4000} defaultValue={initial?.note ?? ""} />
        </div>
      </section>

      {!initial && <p className="text-sm text-charcoal/65">{t("requestForm.mediaLater")}</p>}
      <FieldError>{error ?? undefined}</FieldError>
      <div className="flex justify-end gap-2">
        <LinkButton href={cancelHref} variant="ghost">{t("common.cancel")}</LinkButton>
        <Button type="submit" variant="gold" disabled={pending}>{pending ? t("common.saving") : initial ? t("requestForm.saveChanges") : t("requestForm.saveRequest")}</Button>
      </div>
    </form>
  );
}
