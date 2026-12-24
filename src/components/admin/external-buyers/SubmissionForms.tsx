"use client";

import { useState } from "react";
import {
  deleteExternalRequestAction,
  deleteExternalSubmissionAction,
  saveExternalSubmissionAction,
  setExternalRequestStatusAction,
  setExternalSubmissionStatusAction,
} from "@/actions/external-buyers";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import {
  COMMON_CURRENCIES,
  REQUEST_STATUSES,
  REQUEST_STATUS_LABELS,
  SUBMISSION_STATUSES,
  SUBMISSION_STATUS_LABELS,
} from "@/lib/external-buyers-shared";

export interface SubmissionInitial {
  id: string;
  submittedOn: string;
  status: string;
  description: string | null;
  price: string;
  currency: string;
  note: string | null;
}

/** Adds a stone offered for a request, or edits one. Photos and videos go on its card. */
export function SubmissionDialog({ requestId, initial, today, defaultCurrency }: { requestId: string; initial?: SubmissionInitial; today: string; defaultCurrency: string }) {
  const [open, setOpen] = useState(false);
  const { run, error, pending } = useLedgerAction();
  const idPrefix = initial ? `sub-${initial.id}` : "sub-new";
  return (
    <>
      <Button type="button" size="sm" variant={initial ? "outline" : "gold"} onClick={() => setOpen(true)}>{initial ? "Edit" : "Add a submission"}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? "Edit submission" : "Add a submission"}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => saveExternalSubmissionAction(initial?.id ?? null, requestId, v), () => setOpen(false));
          }}
        >
          <div className="sm:col-span-2">
            <Label htmlFor={`${idPrefix}-description`}>What it is (optional)</Label>
            <Input id={`${idPrefix}-description`} name="description" maxLength={300} defaultValue={initial?.description ?? ""} placeholder="E.g. Blue sapphire 5.2 ct oval, unheated" />
          </div>
          <div>
            <Label htmlFor={`${idPrefix}-date`}>Sent on</Label>
            <Input id={`${idPrefix}-date`} name="submittedOn" type="date" required defaultValue={initial?.submittedOn ?? today} />
          </div>
          <div>
            <Label htmlFor={`${idPrefix}-status`}>Status</Label>
            <Select id={`${idPrefix}-status`} name="status" defaultValue={initial?.status ?? "PENDING"}>
              {SUBMISSION_STATUSES.map((s) => <option key={s} value={s}>{SUBMISSION_STATUS_LABELS[s]}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor={`${idPrefix}-price`}>Price offered (optional)</Label>
            <Input id={`${idPrefix}-price`} name="price" type="number" inputMode="decimal" min="0.01" step="0.01" defaultValue={initial?.price ?? ""} />
          </div>
          <div>
            <Label htmlFor={`${idPrefix}-currency`}>Currency</Label>
            <Input id={`${idPrefix}-currency`} name="currency" required maxLength={3} list={`${idPrefix}-currencies`} autoComplete="off" defaultValue={initial?.currency ?? defaultCurrency} className="uppercase" />
            <datalist id={`${idPrefix}-currencies`}>{COMMON_CURRENCIES.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor={`${idPrefix}-note`}>Note (optional)</Label>
            <Textarea id={`${idPrefix}-note`} name="note" maxLength={4000} defaultValue={initial?.note ?? ""} />
            {!initial && <FieldHint>Add its photos and videos once it&apos;s saved.</FieldHint>}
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

/** Changes a status straight from the list. */
function StatusPicker({ id, value, options, labels, action, label }: {
  id: string;
  value: string;
  options: readonly string[];
  labels: Record<string, string>;
  action: (id: string, status: string) => ReturnType<typeof setExternalSubmissionStatusAction>;
  label: string;
}) {
  const { run, error, pending } = useLedgerAction();
  return (
    <span className="inline-flex flex-col">
      <Select aria-label={label} value={value} disabled={pending} onChange={(e) => run(() => action(id, e.target.value))} className="min-w-36">
        {options.map((s) => <option key={s} value={s}>{labels[s]}</option>)}
      </Select>
      {error && <span role="alert" className="mt-1 text-xs text-red-700">{error}</span>}
    </span>
  );
}

export function SubmissionStatusPicker({ id, value }: { id: string; value: string }) {
  return <StatusPicker id={id} value={value} options={SUBMISSION_STATUSES} labels={SUBMISSION_STATUS_LABELS} action={setExternalSubmissionStatusAction} label="Submission status" />;
}

export function RequestStatusPicker({ id, value }: { id: string; value: string }) {
  return <StatusPicker id={id} value={value} options={REQUEST_STATUSES} labels={REQUEST_STATUS_LABELS} action={setExternalRequestStatusAction} label="Request status" />;
}

export function DeleteSubmission({ id }: { id: string }) {
  return <DeleteButton action={() => deleteExternalSubmissionAction(id)} message="Delete this submission, with its photos and videos? This can't be undone." label="Delete" />;
}

export function DeleteRequest({ id }: { id: string }) {
  return <DeleteButton action={() => deleteExternalRequestAction(id)} message="Delete this request, with all its submissions, photos and videos? This can't be undone." label="Delete request" />;
}
