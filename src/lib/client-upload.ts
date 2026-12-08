import { requestDocumentUpload } from "@/actions/business-documents";
import { DOCUMENT_FILE_TYPES, MAX_DOCUMENT_BYTES } from "@/lib/business-documents-shared";
import { putWithProgress } from "@/lib/client-image";
import { setBusyLabel } from "@/lib/busy";

/** Sends a file from the browser to the private bucket. The form then saves
 * the key it returns. */
export async function uploadPrivateFile(file: File, showProgress: (text: string | null) => void): Promise<{ ok: true; file: { key: string; name: string } } | { ok: false; error: string }> {
  const onProgress = (text: string | null) => {
    showProgress(text);
    setBusyLabel(text);
  };
  if (!DOCUMENT_FILE_TYPES[file.type]) return { ok: false, error: "Use a PDF, JPEG, PNG or WEBP file." };
  if (file.size > MAX_DOCUMENT_BYTES) return { ok: false, error: "Files can be at most 20MB." };
  try {
    onProgress("Uploading...");
    const signed = await requestDocumentUpload({ contentType: file.type, size: file.size });
    if (!signed.ok) return signed;
    await putWithProgress(signed.uploadUrl, file, file.type, (f) => onProgress(`Uploading ${Math.round(f * 100)}%`));
    return { ok: true, file: { key: signed.key, name: file.name } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "The upload failed. Please try again." };
  } finally {
    onProgress(null);
  }
}
