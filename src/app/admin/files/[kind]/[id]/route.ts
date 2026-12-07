import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/rbac";
import { documentReadUrl } from "@/lib/business-documents";

const FIND: Record<string, (id: string) => Promise<{ key: string | null; name: string | null } | null>> = {
  expense: async (id) => named(await prisma.tradeExpense.findUnique({ where: { id }, select: { fileKey: true, fileName: true } })),
  payment: async (id) => named(await prisma.tradePayment.findUnique({ where: { id }, select: { fileKey: true, fileName: true } })),
  logo: async (id) => {
    const profile = await prisma.businessProfile.findUnique({ where: { id }, select: { logoKey: true } });
    return profile && { key: profile.logoKey, name: "logo" };
  },
};
const named = (row: { fileKey: string | null; fileName: string | null } | null) => row && { key: row.fileKey, name: row.fileName };

// Opens a receipt, payment slip or the logo: an ADMIN is sent on to a link
// that stops working after a minute. Anyone else sees nothing here.
export async function GET(_req: Request, ctx: RouteContext<"/admin/files/[kind]/[id]">) {
  const notFound = new Response("Not found", { status: 404 });
  try {
    await requireAdmin();
  } catch {
    return notFound;
  }
  const { kind, id } = await ctx.params;
  const file = Object.hasOwn(FIND, kind) ? await FIND[kind](id) : null;
  if (!file?.key) return notFound;
  return new Response(null, { status: 302, headers: { Location: await documentReadUrl(file.key, file.name), "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
