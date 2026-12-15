// Browser-side image preparation for direct-to-storage uploads (see
// lib/media.ts). Photos keep up to a 4000px long edge (sharp enough for a
// full-size print) and are re-encoded before the bytes leave the device,
// stepping the quality down — and only then the size — until the file is
// under the byte limit the media route can serve. See lib/media-limits.ts.

import { PHOTO_MAX_BYTES, PHOTO_MAX_EDGE, PHOTO_MIN_EDGE, PHOTO_QUALITIES } from "@/lib/media-limits";

async function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function compressImage(file: File): Promise<{ blob: Blob; contentType: "image/webp" | "image/jpeg" }> {
  let bitmap: ImageBitmap;
  try {
    // "from-image" applies the EXIF orientation, so a portrait phone photo
    // isn't uploaded sideways (the server-side version called .rotate()).
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("This image format isn't supported by your browser — please use a JPEG, PNG or WEBP file.");
  }

  const longEdge = Math.max(bitmap.width, bitmap.height);
  let edge = Math.min(PHOTO_MAX_EDGE, longEdge);
  try {
    for (;;) {
      const scale = edge / longEdge;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not process the image in this browser.");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of PHOTO_QUALITIES) {
        // Some browsers (older Safari) can't encode WEBP and silently return
        // a PNG for that request — detect it by the blob's actual type and
        // fall back to JPEG rather than uploading a much larger PNG.
        const webp = await encode(canvas, "image/webp", quality);
        if (webp && webp.type === "image/webp") {
          if (webp.size <= PHOTO_MAX_BYTES) return { blob: webp, contentType: "image/webp" };
          continue;
        }
        const jpeg = await encode(canvas, "image/jpeg", quality);
        if (!jpeg) throw new Error("Could not compress the image.");
        if (jpeg.size <= PHOTO_MAX_BYTES) return { blob: jpeg, contentType: "image/jpeg" };
      }
      // Still too heavy at every quality: a little smaller and try again.
      if (edge <= PHOTO_MIN_EDGE) throw new Error("This image is too detailed to compress under 4MB — please try a different photo.");
      edge = Math.max(PHOTO_MIN_EDGE, Math.round(edge * 0.8));
    }
  } finally {
    bitmap.close();
  }
}

// fetch() has no upload-progress events, and a 30MB video with no progress
// indicator looks exactly like a hang — so this uses XHR.
export function putWithProgress(
  url: string,
  body: Blob,
  contentType: string,
  onProgress: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Storage rejected the upload (${xhr.status}).`)));
    xhr.onerror = () => reject(new Error("Network error while uploading — check your connection and try again."));
    xhr.send(body);
  });
}
