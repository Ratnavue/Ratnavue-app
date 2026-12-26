"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { addExternalMediaAction, deleteExternalMediaAction, requestExternalMediaUpload } from "@/actions/external-buyers";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { MEDIA_ACCEPT, uploadProductFile } from "@/lib/client-media-upload";
import { useBusyState } from "@/lib/hooks/useBusy";
import { useUploadText } from "@/lib/hooks/useUploadText";

export interface MediaItem {
  id: string;
  url: string;
  type: "IMAGE" | "VIDEO";
}

/** The photos and videos of a request or a submission: open one full size,
 * remove one, or add more (several at once; photos are resized first). */
export function ExternalMediaGallery({ items, owner }: { items: MediaItem[]; owner: { requestId: string } | { submissionId: string } }) {
  const t = useTranslations("externalBuyers.media");
  const uploadText = useUploadText();
  const router = useRouter();
  const confirm = useConfirm();
  const inputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useBusyState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles() {
    const files = Array.from(fileInput.current?.files ?? []);
    if (files.length === 0) return;
    setError(null);
    setUploading(true);
    const failures: string[] = [];
    for (const [i, file] of files.entries()) {
      try {
        const { key } = await uploadProductFile(file, setStatus, files.length > 1 ? `(${i + 1}/${files.length})` : "", requestExternalMediaUpload, uploadText);
        const result = await addExternalMediaAction({ key, ...owner });
        if (!result.ok) failures.push(`${file.name}: ${result.error}`);
      } catch (e) {
        failures.push(e instanceof Error ? e.message : t("uploadFailed", { file: file.name }));
      }
    }
    setUploading(false);
    setStatus(null);
    if (failures.length) setError(failures.join(" "));
    if (fileInput.current) fileInput.current.value = "";
    router.refresh();
  }

  async function remove(item: MediaItem) {
    if (!(await confirm(t(item.type === "VIDEO" ? "removeVideoConfirm" : "removePhotoConfirm"), { confirmLabel: t("remove"), cancelLabel: t("cancel"), danger: true }))) return;
    const result = await deleteExternalMediaAction(item.id);
    if (!result.ok) setError(result.error);
    router.refresh();
  }

  return (
    <div>
      {items.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {items.map((item) => (
            <li key={item.id} className="group relative aspect-square overflow-hidden rounded-lg border border-border-subtle bg-charcoal/5">
              <a href={item.url} target="_blank" rel="noopener noreferrer" className="block h-full w-full">
                {item.type === "VIDEO" ? (
                  <video src={item.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- private back-office thumbnails, served as stored
                  <img src={item.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                )}
                {item.type === "VIDEO" && <span className="absolute bottom-1 left-1 rounded bg-night/80 px-1.5 text-[10px] uppercase text-cream">{t("video")}</span>}
              </a>
              <button
                type="button"
                onClick={() => remove(item)}
                aria-label={t(item.type === "VIDEO" ? "removeVideo" : "removePhoto")}
                className="absolute right-1 top-1 rounded-full bg-night/75 p-1.5 text-cream hover:bg-red-700"
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3">
        <label htmlFor={inputId} className="text-sm text-charcoal/80">{t("add")}</label>
        <input id={inputId} ref={fileInput} type="file" multiple accept={MEDIA_ACCEPT} onChange={handleFiles} disabled={uploading} className="mt-1 block text-sm" />
      </div>
      {status && <p className="mt-2 text-xs text-charcoal/70">{status}</p>}
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}
