// Upload limits for product and page photos, shared by the browser-side
// compression (lib/client-image.ts) and the server (lib/media.ts).

/** Longest edge a stored photo keeps — big enough for a sharp full-size
 * print (e.g. a thank-you card); the storefront still shows visitors a
 * right-sized copy through next/image. */
export const PHOTO_MAX_EDGE = 4000;
/** Never shrunk below this to meet the byte limit. */
export const PHOTO_MIN_EDGE = 1600;
/** Each photo is served in one response by app/media/[filename]/route.ts,
 * and a serverless response tops out around 4.5MB, so stored photos stay
 * under 4MB. */
export const PHOTO_MAX_BYTES = 4 * 1024 * 1024;
/** Encoding qualities tried in turn until the photo fits. */
export const PHOTO_QUALITIES = [0.9, 0.84, 0.78, 0.72] as const;
