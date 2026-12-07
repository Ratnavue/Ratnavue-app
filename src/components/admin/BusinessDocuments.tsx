"use client";

import { useState } from "react";
import { deleteBusinessDocument, requestDocumentUpload, saveBusinessDocument } from "@/actions/business-documents";
import { DeleteButton, formValues, useLedgerAction } from "@/components/admin/ledger/shared";
import { Button } from "@/components/ui/Button";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { DOCUMENT_FILE_TYPES, DOCUMENT_KINDS, DOCUMENT_KIND_KEYS, MAX_DOCUMENT_BYTES } from "@/lib/business-documents-shared";
import { putWithProgress } from "@/lib/client-image";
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
      if (!DOCUMENT_FILE_TYPES[file.type]) return { ok: false, error: "Use a PDF, JPEG, PNG or WEBP file." };
      if (file.size > MAX_DOCUMENT_BYTES) return { ok: false, error: "Files can be at most 20MB." };
      try {
        setProgress("Uploading...");
        const signed = await requestDocumentUpload({ contentType: file.type, size: file.size });
        if (!signed.ok) return signed;
        await putWithProgress(signed.uploadUrl, file, file.type, (f) => setProgress(`Uploading ${Math.round(f * 100)}%`));
        upload = { key: signed.key, name: file.name };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "The upload failed. Please try again." };
      } finally {
        setProgress(null);
      }
    }
    return saveBusinessDocument(initial?.id ?? null, { ...values, kind, ...(upload === undefined ? {} : { file: upload }) });
  }

  return (
    <>
      {initial ? (
        <button type="button" className="text-xs text-gold-deep underline" onClick={show}>Edit</button>
      ) : (
        <Button type="button" size="sm" variant="gold" onClick={show}>Add a document</Button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={initial ? "Edit document" : "Add a document"}>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const values = formValues(e.currentTarget);
            run(() => save(values), () => setOpen(false));
          }}
        >
          <div className="sm:col-span-2">
            <Label htmlFor="doc-kind">Type</Label>
            <Select id="doc-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              {DOCUMENT_KIND_KEYS.map((k) => <option key={k} value={k}>{DOCUMENT_KINDS[k]}</option>)}
            </Select>
            <FieldHint>Everything below is optional.</FieldHint>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="doc-title">Name</Label>
            <Input id="doc-title" name="title" maxLength={200} defaultValue={initial?.title ?? ""} placeholder="Left blank, the type is used" />
          </div>
          <div>
            <Label htmlFor="doc-holder">Registered to</Label>
            <Input id="doc-holder" name="holder" maxLength={200} defaultValue={initial?.holder ?? ""} placeholder="Business or person" />
          </div>
          <div>
            <Label htmlFor="doc-number">Number</Label>
            <Input id="doc-number" name="number" maxLength={100} defaultValue={initial?.number ?? ""} placeholder="Registration or licence no." />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="doc-issuer">Issued by</Label>
            <Input id="doc-issuer" name="issuedBy" maxLength={200} defaultValue={initial?.issuedBy ?? ""} placeholder="E.g. National Gem and Jewellery Authority" />
          </div>
          <div>
            <Label htmlFor="doc-issued">Issued on</Label>
            <Input id="doc-issued" name="issuedOn" type="date" defaultValue={initial?.issuedOn ?? ""} />
          </div>
          <div>
            <Label htmlFor="doc-expires">Valid until</Label>
            <Input id="doc-expires" name="expiresOn" type="date" defaultValue={initial?.expiresOn ?? ""} />
          </div>
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor="doc-file">{initial?.fileName && !removeFile ? "Replace the file" : "Scan or file"}</Label>
            <input
              id="doc-file"
              type="file"
              accept={Object.keys(DOCUMENT_FILE_TYPES).join(",")}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-charcoal/75 file:mr-3 file:rounded-full file:border file:border-border-subtle file:bg-surface file:px-4 file:py-2 file:text-sm file:text-charcoal"
            />
            <FieldHint>PDF, JPEG, PNG or WEBP, up to 20MB.</FieldHint>
            {initial?.fileName && !file && (
              <label className="mt-2 flex items-center gap-2 text-sm text-charcoal/75">
                <input type="checkbox" checked={removeFile} onChange={(e) => setRemoveFile(e.target.checked)} />
                <span className="min-w-0 [overflow-wrap:anywhere]">{`Remove ${initial.fileName}`}</span>
              </label>
            )}
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="doc-note">Note</Label>
            <Textarea id="doc-note" name="note" maxLength={5000} defaultValue={initial?.note ?? ""} placeholder="Registered address, renewal fee, who to contact..." />
          </div>
          <FieldError className="sm:col-span-2">{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="gold" disabled={pending}>{progress ?? (pending ? "Saving..." : "Save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function DeleteDocument({ id, name }: { id: string; name: string }) {
  return <DeleteButton action={() => deleteBusinessDocument(id)} message={`Delete "${name}" and its file? This can't be undone.`} />;
}
