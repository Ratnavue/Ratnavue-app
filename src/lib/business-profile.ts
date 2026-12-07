import { prisma } from "@/lib/prisma";

/** What's printed on receipts, invoices and quotes. Admin only. */
export async function getBusinessProfile() {
  const saved = await prisma.businessProfile.findUnique({ where: { id: "default" } });
  return {
    name: saved?.name || "Ratnavue",
    tagline: saved?.name ? (saved.tagline ?? null) : saved?.tagline || "Ceylon Gemstones & Fine Jewelry",
    address: saved?.address ?? null,
    contact: [saved?.phone, saved?.email, saved?.website].filter(Boolean).join(" · ") || null,
    registration: [saved?.registrationNo && `Reg. no. ${saved.registrationNo}`, saved?.taxNo && `TIN/VAT ${saved.taxNo}`].filter(Boolean).join(" · ") || null,
    footer: saved?.footer ?? null,
    hasLogo: !!saved?.logoKey,
  };
}
