"use client";

import { useState } from "react";
import { saveExternalRequestAction } from "@/actions/external-buyers";
import { AddRow, RemoveRow, UnitSelect, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button, LinkButton } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/Field";
import { COMMON_CURRENCIES, REQUEST_STATUSES, REQUEST_STATUS_LABELS } from "@/lib/external-buyers-shared";

export interface RequestLine {
  variety: string;
  amount: string;
  unit: string;
  shape: string;
  clarity: string;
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

const emptyLine = (): RequestLine => ({ variety: "", amount: "", unit: "CT", shape: "", clarity: "" });

/** What a buyer wants: one line per variety, then the budget and the date it opened.
 * Variety, shape and clarity suggest the master data but take anything. */
export function RequestForm({
  buyerId,
  initial,
  today,
  suggestions,
  cancelHref,
}: {
  buyerId: string;
  initial?: RequestInitial;
  today: string;
  suggestions: { varieties: string[]; shapes: string[]; clarities: string[] };
  cancelHref: string;
}) {
  const { run, error, pending } = useLedgerAction();
  const [lines, setLines] = useState<RequestLine[]>(initial?.items.length ? initial.items : [emptyLine()]);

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
        <h2 className="font-serif text-xl text-charcoal">What they want</h2>
        <div className="mt-4 space-y-4">
          {lines.map((line, i) => (
            <div key={i} className="grid items-end gap-3 rounded-lg border border-border-subtle/70 p-3 sm:grid-cols-[2fr_1fr_6rem_1.5fr_1.5fr_auto]">
              <div>
                <Label htmlFor={`line-variety-${i}`}>Variety</Label>
                <Input id={`line-variety-${i}`} required maxLength={100} list="eb-varieties" autoComplete="off" value={line.variety} onChange={(e) => setLine(i, { variety: e.target.value })} placeholder="E.g. Blue sapphire" />
              </div>
              <div>
                <Label htmlFor={`line-amount-${i}`}>Amount</Label>
                <Input id={`line-amount-${i}`} required type="number" inputMode="decimal" min="0.01" step="0.01" value={line.amount} onChange={(e) => setLine(i, { amount: e.target.value })} />
              </div>
              <div>
                <span className="mb-1 block text-sm text-charcoal/80" aria-hidden>Unit</span>
                <UnitSelect value={line.unit} onChange={(unit) => setLine(i, { unit })} />
              </div>
              <div>
                <Label htmlFor={`line-shape-${i}`}>Shape (optional)</Label>
                <Input id={`line-shape-${i}`} maxLength={100} list="eb-shapes" autoComplete="off" value={line.shape} onChange={(e) => setLine(i, { shape: e.target.value })} />
              </div>
              <div>
                <Label htmlFor={`line-clarity-${i}`}>Expected clarity (optional)</Label>
                <Input id={`line-clarity-${i}`} maxLength={100} list="eb-clarities" autoComplete="off" value={line.clarity} onChange={(e) => setLine(i, { clarity: e.target.value })} />
              </div>
              {lines.length > 1 ? <RemoveRow onClick={() => setLines((prev) => prev.filter((_, j) => j !== i))} /> : <span />}
            </div>
          ))}
        </div>
        <AddRow onClick={() => setLines((prev) => [...prev, emptyLine()])}>Add another variety</AddRow>
        <datalist id="eb-varieties">{suggestions.varieties.map((v) => <option key={v} value={v} />)}</datalist>
        <datalist id="eb-shapes">{suggestions.shapes.map((v) => <option key={v} value={v} />)}</datalist>
        <datalist id="eb-clarities">{suggestions.clarities.map((v) => <option key={v} value={v} />)}</datalist>
      </section>

      <section className="grid gap-4 rounded-xl border border-border-subtle bg-surface p-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="req-title">Title (optional)</Label>
          <Input id="req-title" name="title" maxLength={200} defaultValue={initial?.title ?? ""} placeholder="E.g. Matched pair for earrings" />
        </div>
        <div>
          <Label htmlFor="req-opened">Opened on</Label>
          <Input id="req-opened" name="openedOn" type="date" required defaultValue={initial?.openedOn ?? today} />
        </div>
        {initial && (
          <div>
            <Label htmlFor="req-status">Status</Label>
            <Select id="req-status" name="status" defaultValue={initial.status}>
              {REQUEST_STATUSES.map((s) => <option key={s} value={s}>{REQUEST_STATUS_LABELS[s]}</option>)}
            </Select>
          </div>
        )}
        <div>
          <Label htmlFor="req-budget">Budget (optional)</Label>
          <Input id="req-budget" name="budget" type="number" inputMode="decimal" min="0.01" step="0.01" defaultValue={initial?.budget ?? ""} />
          <FieldHint>Leave it empty for an open budget.</FieldHint>
        </div>
        <div>
          <Label htmlFor="req-currency">Currency</Label>
          <Input id="req-currency" name="budgetCurrency" required maxLength={3} list="eb-currencies" autoComplete="off" defaultValue={initial?.budgetCurrency ?? "USD"} className="uppercase" />
          <datalist id="eb-currencies">{COMMON_CURRENCIES.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="req-note">Note (optional)</Label>
          <Textarea id="req-note" name="note" maxLength={4000} defaultValue={initial?.note ?? ""} />
        </div>
      </section>

      {!initial && <p className="text-sm text-charcoal/65">You can add the buyer&apos;s photos and videos once the request is saved.</p>}
      <FieldError>{error ?? undefined}</FieldError>
      <div className="flex justify-end gap-2">
        <LinkButton href={cancelHref} variant="ghost">Cancel</LinkButton>
        <Button type="submit" variant="gold" disabled={pending}>{pending ? "Saving..." : initial ? "Save changes" : "Save request"}</Button>
      </div>
    </form>
  );
}
