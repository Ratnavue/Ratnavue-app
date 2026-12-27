"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { deleteBusinessDocument, saveBusinessDocument } from "@/actions/business-documents";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { DOCUMENT_FILE_TYPES, DOCUMENT_KIND_KEYS } from "@/lib/business-documents-shared";
import { uploadPrivateFile } from "@/lib/client-upload";
import type { ActionResult } from "@/actions/auth";

export interface DocumentInitial {
  id: string;
  kind: string;
  title: string | null;
  holder: string | null;
  number: string | null;
  issuedBy: string | null;
  issuedOn: string | null;
  expiresOn: string | null;
  note: string | null;
  fileName: string | null;
}

/** Adds a document, or (`initial`) edits one. */
export function DocumentDialog({ initial }: { initial?: DocumentInitial }) {
  const t = useTranslations("admin.documents");
  const tc = useTranslations("admin.common");
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(initial?.kind ?? DOCUMENT_KIND_KEYS[0]);
  const [file, setFile] = useState<File | null>(null);
  const [removeFile, setRemoveFile] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const { run, error, pending } = useLedgerAction();

  function show() {
    setKind(initial?.kind ?? DOCUMENT_KIND_KEYS[0]);
    setFile(null);
    setRemoveFile(false);
    setOpen(true);
  }

  async function save(values: Record<string, string>): Promise<ActionResult> {
    let upload: { key: string; name: string } | null | undefined = removeFile ? null : undefined;
    if (file) {
      const sent = await uploadPrivateFile(file, setProgress);
      if (!sent.ok) return sent;
      upload = sent.file;
    }
    return saveBusinessDocument(initial?.id ?? null, { ...values, kind, ...(upload === undefined ? {} : { file: upload }) });
  }

  return (
    <>
      {initial ? (
        <button type="button" className="text-xs text-gold-deep underline" onClick={show}>{t("edit")}</button>
      ) : (
        <Button type="button" size="sm" variant="gold" onClick={show}>{t("add")}</Button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? t("editTitle") : t("add")}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const values = formValues(e.currentTarget);
            run(() => save(values), () => setOpen(false));
          }}
        >
          <div className="sm:col-span-2">
            <Label htmlFor="doc-kind">{t("type")}</Label>
            <Select id="doc-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              {DOCUMENT_KIND_KEYS.map((k) => <option key={k} value={k}>{t(`kinds.${k}`)}</option>)}
            </Select>
            <FieldHint>{t("optionalHint")}</FieldHint>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="doc-title">{t("name")}</Label>
            <Input id="doc-title" name="title" maxLength={200} defaultValue={initial?.title ?? ""} placeholder={t("namePlaceholder")} />
          </div>
          <div>
            <Label htmlFor="doc-holder">{t("registeredTo")}</Label>
            <Input id="doc-holder" name="holder" maxLength={200} defaultValue={initial?.holder ?? ""} placeholder={t("holderPlaceholder")} />
          </div>
          <div>
            <Label htmlFor="doc-number">{t("number")}</Label>
            <Input id="doc-number" name="number" maxLength={100} defaultValue={initial?.number ?? ""} placeholder={t("numberPlaceholder")} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="doc-issuer">{t("issuedBy")}</Label>
            <Input id="doc-issuer" name="issuedBy" maxLength={200} defaultValue={initial?.issuedBy ?? ""} placeholder={t("issuerPlaceholder")} />
          </div>
          <div>
            <Label htmlFor="doc-issued">{t("issuedOn")}</Label>
            <Input id="doc-issued" name="issuedOn" type="date" defaultValue={initial?.issuedOn ?? ""} />
          </div>
          <div>
            <Label htmlFor="doc-expires">{t("validUntil")}</Label>
            <Input id="doc-expires" name="expiresOn" type="date" defaultValue={initial?.expiresOn ?? ""} />
          </div>
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor="doc-file">{initial?.fileName && !removeFile ? t("replaceFile") : t("scanOrFile")}</Label>
            <input
              id="doc-file"
              type="file"
              accept={Object.keys(DOCUMENT_FILE_TYPES).join(",")}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-charcoal/75 file:mr-3 file:rounded-full file:border file:border-border-subtle file:bg-surface file:px-4 file:py-2 file:text-sm file:text-charcoal"
            />
            <FieldHint>{t("fileHint")}</FieldHint>
            {initial?.fileName && !file && (
              <label className="mt-2 flex items-center gap-2 text-sm text-charcoal/75">
                <input type="checkbox" checked={removeFile} onChange={(e) => setRemoveFile(e.target.checked)} />
                <span className="min-w-0 [overflow-wrap:anywhere]">{t("removeFile", { name: initial.fileName })}</span>
              </label>
            )}
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="doc-note">{t("note")}</Label>
            <Textarea id="doc-note" name="note" maxLength={5000} defaultValue={initial?.note ?? ""} placeholder={t("notePlaceholder")} />
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tc("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>{progress ?? (pending ? tc("saving") : tc("save"))}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function DeleteDocument({ id, name }: { id: string; name: string }) {
  const t = useTranslations("admin.documents");
  return <DeleteButton action={() => deleteBusinessDocument(id)} message={t("deleteConfirm", { name })} />;
}
