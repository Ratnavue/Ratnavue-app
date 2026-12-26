"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Award, FileText, X } from "lucide-react";
import { addExternalMediaAction, deleteExternalMediaAction, requestExternalMediaUpload } from "@/actions/external-buyers";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { MEDIA_ACCEPT, uploadProductFile, type UploadText } from "@/lib/client-media-upload";
import { putWithProgress } from "@/lib/client-image";
import { externalFileKind } from "@/lib/external-buyers-shared";
import { useBusyState } from "@/lib/hooks/useBusy";
import { useUploadText } from "@/lib/hooks/useUploadText";

export interface MediaItem {
  id: string;
  url: string;
  type: "IMAGE" | "VIDEO";
  fileName?: string | null;
  certificate?: boolean;
}

export type MediaOwner = { requestId: string } | { submissionId: string };

/** What the file pickers take: photos, videos and PDFs; a certificate is a scan or a PDF. */
export const FILE_ACCEPT = `${MEDIA_ACCEPT},application/pdf`;
export const CERTIFICATE_ACCEPT = "image/*,application/pdf";

/**
 * Uploads files one after another and attaches each to `owner`. Photos are
 * resized first; PDFs go up as they are. Returns what went wrong, if anything.
 */
export async function uploadExternalFiles(
  files: File[],
  owner: MediaOwner,
  { certificate = false, onStatus, text, failedText }: { certificate?: boolean; onStatus: (status: string) => void; text: UploadText; failedText: (file: string) => string },
): Promise<string[]> {
  const failures: string[] = [];
  for (const [i, file] of files.entries()) {
    const label = files.length > 1 ? `(${i + 1}/${files.length})` : "";
    try {
      let key: string;
      if (file.type === "application/pdf") {
        const signed = await requestExternalMediaUpload({ contentType: file.type, size: file.size });
        if (!signed.ok) throw new Error(`${file.name}: ${text.serverError(signed.error)}`);
        await putWithProgress(signed.uploadUrl, file, file.type, (fraction) => onStatus(`${label} ${text.uploading(file.name, Math.round(fraction * 100))}`.trim()));
        key = signed.key;
      } else {
        key = (await uploadProductFile(file, onStatus, label, requestExternalMediaUpload, text)).key;
      }
      const result = await addExternalMediaAction({ key, ...owner, fileName: file.name, certificate });
      if (!result.ok) failures.push(`${file.name}: ${result.error}`);
    } catch (e) {
      failures.push(e instanceof Error ? e.message : failedText(file.name));
    }
  }
  return failures;
}

/** The files of a request or a submission: photos, videos, PDFs and
 * certificates. Open one full size, remove one, or add more. */
export function ExternalMediaGallery({ items, owner, compact = false }: { items: MediaItem[]; owner: MediaOwner; compact?: boolean }) {
  const t = useTranslations("externalBuyers.media");
  const uploadText = useUploadText();
  const router = useRouter();
  const confirm = useConfirm();
  const inputId = useId();
  const [uploading, setUploading] = useBusyState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles(input: HTMLInputElement, certificate: boolean) {
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;
    setError(null);
    setUploading(true);
    const failures = await uploadExternalFiles(files, owner, { certificate, onStatus: setStatus, text: uploadText, failedText: (file) => t("uploadFailed", { file }) });
    setUploading(false);
    setStatus(null);
    if (failures.length) setError(failures.join(" "));
    input.value = "";
    router.refresh();
  }

  async function remove(item: MediaItem) {
    const kind = externalFileKind(item);
    const question = item.certificate ? t("removeCertificateConfirm") : kind === "VIDEO" ? t("removeVideoConfirm") : kind === "PDF" ? t("removePdfConfirm") : t("removePhotoConfirm");
    if (!(await confirm(question, { confirmLabel: t("remove"), cancelLabel: t("cancel"), danger: true }))) return;
    const result = await deleteExternalMediaAction(item.id);
    if (!result.ok) setError(result.error);
    router.refresh();
  }

  const certificates = items.filter((m) => m.certificate);
  const others = items.filter((m) => !m.certificate);

  return (
    <div>
      {certificates.length > 0 && (
        <ul className="mb-3 flex flex-wrap gap-2">
          {certificates.map((item) => (
            <li key={item.id} className="flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 py-1 pl-3 pr-1 text-xs text-emerald-900">
              <a href={item.url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-1.5 hover:underline">
                <Award size={13} aria-hidden />
                <span className="max-w-48 truncate">{item.fileName || t("certificate")}</span>
              </a>
              <button type="button" onClick={() => remove(item)} aria-label={t("removeCertificate")} className="rounded-full p-1 hover:bg-emerald-100">
                <X size={11} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {others.map((item) => {
            const kind = externalFileKind(item);
            return (
              <li key={item.id} className="group relative aspect-square overflow-hidden rounded-lg border border-border-subtle bg-charcoal/5">
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="block h-full w-full">
                  {kind === "VIDEO" ? (
                    <video src={item.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                  ) : kind === "PDF" ? (
                    <span className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-charcoal/70">
                      <FileText size={26} strokeWidth={1.5} aria-hidden />
                      <span className="line-clamp-2 break-all text-[11px]">{item.fileName || t("pdf")}</span>
                    </span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- private back-office thumbnails, served as stored
                    <img src={item.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                  )}
                  {kind !== "IMAGE" && <span className="absolute bottom-1 left-1 rounded bg-night/80 px-1.5 text-[10px] uppercase text-cream">{kind === "VIDEO" ? t("video") : t("pdf")}</span>}
                </a>
                <button
                  type="button"
                  onClick={() => remove(item)}
                  aria-label={kind === "VIDEO" ? t("removeVideo") : kind === "PDF" ? t("removePdf") : t("removePhoto")}
                  className="absolute right-1 top-1 rounded-full bg-night/75 p-1.5 text-cream hover:bg-red-700"
                >
                  <X size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className={compact ? "mt-2 grid gap-3 sm:grid-cols-2" : "mt-3 flex flex-wrap gap-x-8 gap-y-3"}>
        <div>
          <label htmlFor={`${inputId}-files`} className="text-sm text-charcoal/80">{t("add")}</label>
          <input id={`${inputId}-files`} type="file" multiple accept={FILE_ACCEPT} onChange={(e) => handleFiles(e.currentTarget, false)} disabled={uploading} className="mt-1 block max-w-full text-sm" />
        </div>
        <div>
          <label htmlFor={`${inputId}-cert`} className="text-sm text-charcoal/80">{t("addCertificate")}</label>
          <input id={`${inputId}-cert`} type="file" accept={CERTIFICATE_ACCEPT} onChange={(e) => handleFiles(e.currentTarget, true)} disabled={uploading} className="mt-1 block max-w-full text-sm" />
        </div>
      </div>
      {status && <p className="mt-2 text-xs text-charcoal/70">{status}</p>}
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}
