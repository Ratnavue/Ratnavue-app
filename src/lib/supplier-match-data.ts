import { prisma } from "@/lib/prisma";
import { whatsappNumber, type MatchSupplier } from "@/lib/supplier-match";

export interface SupplierContact {
  whatsapp: string | null;
  email: string | null;
}

/**
 * Everything the supplier finder weighs, for every supplier: their tags, the
 * stock they sold you, and their offers on buyers' requests. With
 * `contacts` (admins only), how to reach each one too.
 */
export async function loadSupplierMatchData(contacts: boolean): Promise<{ suppliers: MatchSupplier[]; contacts: Record<string, SupplierContact> }> {
  const rows = await prisma.supplier.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, specialties: true, phone: true, whatsapp: true, email: true,
      lots: { select: { name: true, acquiredAt: true, stockItems: { select: { name: true } } } },
      externalSubmissions: { select: { requestId: true, status: true, buyerResponse: true, createdAt: true, description: true, request: { select: { items: { select: { variety: true } } } } } },
    },
  });
  return {
    suppliers: rows.map((s) => ({
      id: s.id,
      name: s.name,
      specialties: s.specialties,
      lots: s.lots.map((l) => ({ names: [l.name, ...l.stockItems.map((x) => x.name)], acquiredAt: l.acquiredAt })),
      offers: s.externalSubmissions.map((o) => ({
        requestId: o.requestId,
        varieties: [...o.request.items.map((x) => x.variety), ...(o.description ? [o.description] : [])],
        status: o.status,
        buyerResponse: o.buyerResponse,
        at: o.createdAt,
      })),
    })),
    contacts: contacts ? Object.fromEntries(rows.map((s) => [s.id, { whatsapp: whatsappNumber(s.whatsapp || s.phone), email: s.email }])) : {},
  };
}
