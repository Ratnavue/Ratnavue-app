import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { documentReadUrl } from "@/lib/business-documents";

// Opens a business document's file: an ADMIN is sent on to a link that stops
// working after a minute. Anyone else sees nothing here.
export async function GET(_req: Request, ctx: RouteContext<"/admin/documents/[id]/file">) {
  const notFound = new Response("Not found", { status: 404 });
  try {
    await requireAdmin();
  } catch {
    return notFound;
  }
  const { id } = await ctx.params;
  const doc = await prisma.businessDocument.findUnique({ where: { id }, select: { fileKey: true, fileName: true } });
  if (!doc?.fileKey) return notFound;
  return new Response(null, {
    status: 302,
    headers: { Location: await documentReadUrl(doc.fileKey, doc.fileName), "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}
