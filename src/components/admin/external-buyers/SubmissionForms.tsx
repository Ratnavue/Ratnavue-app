"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  deleteExternalRequestAction,
  deleteExternalSubmissionAction,
  saveExternalSubmissionAction,
  setExternalRequestStatusAction,
  setExternalSubmissionStatusAction,
} from "@/actions/external-buyers";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { useWords } from "@/components/admin/external-buyers/useWords";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { SupplierPicker, type SupplierOption } from "@/components/admin/external-buyers/SupplierPicker";
import { COMMON_CURRENCIES, REQUEST_STATUSES, SUBMISSION_STATUSES } from "@/lib/external-buyers-shared";

export interface SubmissionInitial {
  id: string;
  submittedOn: string;
  status: string;
  description: string | null;
  price: string;
  currency: string;
  note: string | null;
  supplier?: SupplierOption | null;
}

/** Adds a stone offered for a request, or edits one. Photos and videos go on its card. */
/** `suppliers` is given to admins only: it adds the supplier link. */
export function SubmissionDialog({ requestId, initial, today, defaultCurrency, suppliers }: { requestId: string; initial?: SubmissionInitial; today: string; defaultCurrency: string; suppliers?: SupplierOption[] }) {
  const t = useTranslations("externalBuyers");
  const [open, setOpen] = useState(false);
  const { run, error, pending } = useLedgerAction(useWords());
  const idPrefix = initial ? `sub-${initial.id}` : "sub-new";
  return (
    <>
      <Button type="button" size="sm" variant={initial ? "outline" : "gold"} onClick={() => setOpen(true)}>{initial ? t("common.edit") : t("submissionForm.add")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? t("submissionForm.editTitle") : t("submissionForm.add")}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = formValues(e.currentTarget);
            run(() => saveExternalSubmissionAction(initial?.id ?? null, requestId, v), () => setOpen(false));
          }}
        >
          <div className="sm:col-span-2">
            <Label htmlFor={`${idPrefix}-description`}>{t("submissionForm.what")}</Label>
            <Input id={`${idPrefix}-description`} name="description" maxLength={300} defaultValue={initial?.description ?? ""} placeholder={t("submissionForm.whatPlaceholder")} />
          </div>
          {suppliers && (
            <div className="sm:col-span-2">
              <SupplierPicker idPrefix={idPrefix} suppliers={suppliers} initial={initial?.supplier} />
            </div>
          )}
          <div>
            <Label htmlFor={`${idPrefix}-date`}>{t("submissionForm.sentOn")}</Label>
            <Input id={`${idPrefix}-date`} name="submittedOn" type="date" required defaultValue={initial?.submittedOn ?? today} />
          </div>
          <div>
            <Label htmlFor={`${idPrefix}-status`}>{t("submissionForm.status")}</Label>
            <Select id={`${idPrefix}-status`} name="status" defaultValue={initial?.status ?? "PENDING"}>
              {SUBMISSION_STATUSES.map((s) => <option key={s} value={s}>{t(`submissionStatus.${s}`)}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor={`${idPrefix}-price`}>{t("submissionForm.price")}</Label>
            <Input id={`${idPrefix}-price`} name="price" type="number" inputMode="decimal" min="0.01" step="0.01" defaultValue={initial?.price ?? ""} />
          </div>
          <div>
            <Label htmlFor={`${idPrefix}-currency`}>{t("common.currency")}</Label>
            <Input id={`${idPrefix}-currency`} name="currency" required maxLength={3} list={`${idPrefix}-currencies`} autoComplete="off" defaultValue={initial?.currency ?? defaultCurrency} className="uppercase" />
            <datalist id={`${idPrefix}-currencies`}>{COMMON_CURRENCIES.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor={`${idPrefix}-note`}>{t("common.noteOptional")}</Label>
            <Textarea id={`${idPrefix}-note`} name="note" maxLength={4000} defaultValue={initial?.note ?? ""} />
            {!initial && <FieldHint>{t("submissionForm.mediaLater")}</FieldHint>}
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{pending ? t("common.saving") : t("common.save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Changes a status straight from the list. */
function StatusPicker({ id, value, options, label, action }: {
  id: string;
  value: string;
  options: { value: string; label: string }[];
  label: string;
  action: (id: string, status: string) => ReturnType<typeof setExternalSubmissionStatusAction>;
}) {
  const { run, error, pending } = useLedgerAction(useWords());
  return (
    <span className="inline-flex flex-col">
      <Select aria-label={label} value={value} disabled={pending} onChange={(e) => run(() => action(id, e.target.value))} className="min-w-36">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
      {error && <span role="alert" className="mt-1 text-xs text-red-700">{error}</span>}
    </span>
  );
}

export function SubmissionStatusPicker({ id, value }: { id: string; value: string }) {
  const t = useTranslations("externalBuyers");
  const options = SUBMISSION_STATUSES.map((s) => ({ value: s, label: t(`submissionStatus.${s}`) }));
  return <StatusPicker id={id} value={value} options={options} label={t("submissionForm.statusLabel")} action={setExternalSubmissionStatusAction} />;
}

export function RequestStatusPicker({ id, value }: { id: string; value: string }) {
  const t = useTranslations("externalBuyers");
  const options = REQUEST_STATUSES.map((s) => ({ value: s, label: t(`requestStatus.${s}`) }));
  return <StatusPicker id={id} value={value} options={options} label={t("request.statusLabel")} action={setExternalRequestStatusAction} />;
}

export function DeleteSubmission({ id }: { id: string }) {
  const t = useTranslations("externalBuyers.submissionForm");
  return <DeleteButton action={() => deleteExternalSubmissionAction(id)} message={t("deleteConfirm")} label={t("delete")} words={useWords()} />;
}

export function DeleteRequest({ id }: { id: string }) {
  const t = useTranslations("externalBuyers.request");
  return <DeleteButton action={() => deleteExternalRequestAction(id)} message={t("deleteConfirm")} label={t("delete")} words={useWords()} />;
}
