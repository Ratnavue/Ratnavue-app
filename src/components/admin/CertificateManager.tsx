"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { uploadCertificateFile, removeCertificateFile } from "@/actions/catalog-admin";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Button } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

export function CertificateManager({ gemstoneId, certFileUrl, canRemove = true }: { gemstoneId: string; certFileUrl: string | null; canRemove?: boolean }) {
  const router = useRouter();
  const t = useTranslations("admin.catalog.cert");
  const message = useAdminMessage();
  const [pending, startTransition] = useBusyTransition();
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const confirm = useConfirm();

  function handleUpload() {
    const file = fileInput.current?.files?.[0];
    if (!file) return;
    setError(null);
    const formData = new FormData();
    formData.set("file", file);
    startTransition(async () => {
      const result = await uploadCertificateFile(gemstoneId, formData);
      if (!result.ok) setError(message(result.error));
      if (fileInput.current) fileInput.current.value = "";
      router.refresh();
    });
  }

  async function handleRemove() {
    if (!(await confirm(t("removeConfirm")))) return;
    startTransition(async () => {
      await removeCertificateFile(gemstoneId);
      router.refresh();
    });
  }

  return (
    <div>
      {certFileUrl ? (
        <div className="flex items-center gap-3 rounded-lg border border-border-subtle bg-ivory-soft px-4 py-3">
          <FileText size={18} className="shrink-0 text-charcoal/60" />
          <a href={certFileUrl} target="_blank" rel="noopener noreferrer" className="flex-1 truncate text-sm text-charcoal underline decoration-charcoal/30 underline-offset-2 hover:text-gold">
            {t("view")}
          </a>
          {canRemove && (
          <button type="button" title={t("remove")} aria-label={t("remove")} onClick={handleRemove} disabled={pending} className="shrink-0 rounded p-1.5 text-charcoal/50 hover:bg-charcoal/10 hover:text-red-700">
            <Trash2 size={16} />
          </button>
          )}
        </div>
      ) : (
        <p className="text-sm text-charcoal/50">{t("none")}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <input ref={fileInput} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="text-sm" />
        <Button type="button" variant="outline" size="sm" onClick={handleUpload} disabled={pending}>
          {pending ? t("uploading") : certFileUrl ? t("replace") : t("upload")}
        </Button>
      </div>
      <p className="mt-1.5 text-xs text-charcoal/45">{t("formats")}</p>
      <FieldError>{error ?? undefined}</FieldError>
    </div>
  );
}
