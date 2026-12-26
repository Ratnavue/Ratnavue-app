"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { attachFileAction } from "@/actions/trade-payments";
import { useLedgerAction } from "@/components/admin/ledger/shared";
import { Label } from "@/components/ui/Field";
import { DOCUMENT_FILE_TYPES } from "@/lib/business-documents-shared";
import { uploadPrivateFile } from "@/lib/client-upload";
import type { ActionResult } from "@/actions/auth";

const ACCEPT = Object.keys(DOCUMENT_FILE_TYPES).join(",");

/** uploadPrivateFile's English progress ("Uploading 40%") in the admin's language. */
export function useProgressText() {
  const t = useTranslations("admin.ledger.files");
  return (text: string | null) => {
    if (text == null) return null;
    const percent = /^Uploading (\d+)%$/.exec(text);
    if (percent) return t("uploadingPercent", { percent: Number(percent[1]) });
    return text === "Uploading..." ? t("uploading") : text;
  };
}

export function FileInput({ id, label, accept = ACCEPT, onChange }: { id: string; label: string; accept?: string; onChange: (file: File | null) => void }) {
  return (
    <div className="min-w-0">
      <Label htmlFor={id}>{label}</Label>
      <input
        id={id}
        type="file"
        accept={accept}
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        className="block w-full text-sm text-charcoal/75 file:mr-3 file:rounded-full file:border file:border-border-subtle file:bg-surface file:px-4 file:py-2 file:text-sm file:text-charcoal"
      />
    </div>
  );
}

/** Uploads the chosen file, if any, before saving. `progress` is for the
 * submit button. */
export function useFileSave() {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const progressText = useProgressText();
  async function saveWithFile(save: (file: { key: string; name: string } | null) => Promise<ActionResult>): Promise<ActionResult> {
    if (!file) return save(null);
    const sent = await uploadPrivateFile(file, setProgress);
    return sent.ok ? save(sent.file) : sent;
  }
  return { setFile, progress: progressText(progress), saveWithFile };
}

/** Opens a saved receipt or slip, or adds one. */
export function AttachedFile({ kind, id, hasFile }: { kind: "expense" | "payment"; id: string; hasFile: boolean }) {
  const [progress, setProgress] = useState<string | null>(null);
  const { run, error, pending } = useLedgerAction();
  const t = useTranslations("admin.ledger.files");
  const tCommon = useTranslations("admin.common");
  const progressText = useProgressText();
  if (hasFile) return <a href={`/admin/files/${kind}/${id}`} target="_blank" rel="noreferrer" className="text-xs text-gold-deep underline">{t(kind === "expense" ? "openReceipt" : "openSlip")}</a>;
  return (
    <span>
      <label className="cursor-pointer text-xs text-gold-deep underline focus-within:outline focus-within:outline-2">
        {progressText(progress) ?? (pending ? tCommon("saving") : t(kind === "expense" ? "addReceipt" : "addSlip"))}
        <input
          type="file"
          accept={ACCEPT}
          className="sr-only"
          disabled={pending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            run(async () => {
              const sent = await uploadPrivateFile(file, setProgress);
              return sent.ok ? attachFileAction(kind, id, sent.file) : sent;
            });
          }}
        />
      </label>
      {error && <span role="alert" className="ml-2 text-xs text-red-700">{error}</span>}
    </span>
  );
}
