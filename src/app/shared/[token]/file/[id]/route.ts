import { GetObjectCommand } from "@aws-sdk/client-s3";
import { prisma } from "@/lib/prisma";
import { storageClient, MEDIA_BUCKET } from "@/lib/supabase";
import { readCached, writeCached } from "@/lib/media-cache";
import { signedReadUrl } from "@/lib/media";
import { hasSharePass, shareState } from "@/lib/external-share";

// A photo, video or PDF on a shared request, for the buyer only: it opens
// for a browser that has typed the link's code (its pass), while the link
// isn't paused or expired, and only for a file that link shows. The page
// links here rather than to /media/<file>, so the stored address is never
// handed out.

const IMAGE_TYPES: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", avif: "image/avif" };
const NO_STORE = { "Cache-Control": "private, no-store" };
const deny = (status: number) => new Response(status === 404 ? "Not found" : "Not allowed", { status, headers: NO_STORE });

export async function GET(_req: Request, ctx: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await ctx.params;
  if (token.length > 64 || id.length > 64) return deny(404);

  const share = await prisma.externalRequestShare.findUnique({
    where: { token },
    select: { id: true, code: true, requestId: true, maxOpens: true, opens: true, expiresAt: true, pausedAt: true, lockedAt: true, showSubmissions: true, showRejected: true },
  });
  if (!share) return deny(404);
  const state = shareState(share);
  if (state === "paused" || state === "expired") return deny(403);
  if (!(await hasSharePass(share))) return deny(403);

  const media = await prisma.externalMedia.findUnique({ where: { id }, select: { url: true, requestId: true, submission: { select: { requestId: true, status: true } } } });
  const shown =
    !!media &&
    (media.requestId === share.requestId ||
      (media.submission?.requestId === share.requestId && share.showSubmissions && (share.showRejected || media.submission.status !== "REJECTED")));
  if (!media || !shown) return deny(404);

  const filename = media.url.replace(/^\/media\//, "");
  if (!/^[\w.-]+$/.test(filename)) return deny(404);
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";

  // Videos and PDFs: a short-lived signed address, as app/media does, since
  // they can be larger than one response here may carry.
  if (!IMAGE_TYPES[ext]) {
    try {
      return new Response(null, { status: 302, headers: { Location: await signedReadUrl(filename, 600), ...NO_STORE } });
    } catch (err) {
      console.error(`Could not sign ${filename} for a share link:`, err);
      return new Response("Storage error", { status: 502, headers: NO_STORE });
    }
  }

  let buffer = await readCached(filename);
  if (!buffer) {
    try {
      const result = await storageClient().send(new GetObjectCommand({ Bucket: MEDIA_BUCKET, Key: filename }));
      const bytes = await result.Body?.transformToByteArray();
      if (!bytes) return deny(404);
      buffer = Buffer.from(bytes);
      void writeCached(filename, buffer);
    } catch (err) {
      const name = (err as { name?: string })?.name ?? "";
      if (/NoSuchKey|NotFound/i.test(name)) return deny(404);
      console.error(`Share link file fetch failed for ${filename}:`, err);
      return new Response("Storage error", { status: 502, headers: NO_STORE });
    }
  }
  return new Response(new Uint8Array(buffer), {
    headers: { "Content-Type": IMAGE_TYPES[ext], "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
