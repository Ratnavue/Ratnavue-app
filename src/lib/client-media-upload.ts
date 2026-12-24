import { requestProductMediaUpload } from "@/actions/media";
import { setBusyLabel } from "@/lib/busy";
import { compressImage, putWithProgress } from "@/lib/client-image";
import { fastStartMp4 } from "@/lib/mp4-faststart";

export const MEDIA_ACCEPT = "image/*,video/mp4,video/webm,video/quicktime";
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

/** Uploads one photo or video straight from the browser to storage and
 * returns its storage key. One file at a time, straight to storage (see
 * lib/media.ts): a Server Action would cap each file at the action body
 * limit, which a phone photo or any video blows past. Photos are compressed
 * first. Throws a readable Error on any failure. */
type RequestUpload = (input: { contentType: string; size: number }) => Promise<{ ok: true; key: string; uploadUrl: string } | { ok: false; error: string }>;

export async function uploadProductFile(
  file: File,
  showStatus: (message: string) => void,
  label = "",
  // Who signs the upload: the catalog by default; other pages pass their own action.
  requestUpload: RequestUpload = requestProductMediaUpload,
): Promise<{ key: string; type: "IMAGE" | "VIDEO" }> {
  const onStatus = (message: string) => {
    showStatus(message);
    setBusyLabel(message);
  };
  const isVideo = VIDEO_TYPES.includes(file.type);
  if (!isVideo && !file.type.startsWith("image/")) {
    throw new Error(`${file.name}: unsupported file type. Use JPEG/PNG/WEBP images or MP4/WEBM/MOV videos.`);
  }

  onStatus(`${label} Preparing ${file.name}...`.trim());
  // MP4/MOV get their index moved to the front so playback can start
  // before the whole file arrives (see lib/mp4-faststart.ts).
  const prepared = isVideo
    ? { blob: file.type === "video/webm" ? (file as Blob) : await fastStartMp4(file), contentType: file.type }
    : await compressImage(file);

  const signed = await requestUpload({ contentType: prepared.contentType, size: prepared.blob.size });
  if (!signed.ok) throw new Error(`${file.name}: ${signed.error}`);

  await putWithProgress(signed.uploadUrl, prepared.blob, prepared.contentType, (fraction) =>
    onStatus(`${label} Uploading ${file.name} — ${Math.round(fraction * 100)}%`.trim()),
  );
  return { key: signed.key, type: isVideo ? "VIDEO" : "IMAGE" };
}
