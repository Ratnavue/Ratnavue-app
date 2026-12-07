import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { BusinessProfileForm } from "@/components/admin/ledger/BackOffice";

export default async function BusinessProfilePage() {
  const p = await prisma.businessProfile.findUnique({ where: { id: "default" } });
  return (
    <div>
      <BackLink href="/admin" label="Back to Dashboard" />
      <h1 className="font-serif text-3xl text-charcoal">Business Profile</h1>
      <p className="mt-1 mb-6 max-w-prose text-sm text-charcoal/65">Printed at the top of receipts, invoices, quotes and credit notes. It doesn&apos;t change the store.</p>
      <BusinessProfileForm
        key={p?.updatedAt.getTime()}
        initial={{ name: p?.name ?? null, tagline: p?.tagline ?? null, address: p?.address ?? null, phone: p?.phone ?? null, email: p?.email ?? null, website: p?.website ?? null, registrationNo: p?.registrationNo ?? null, taxNo: p?.taxNo ?? null, footer: p?.footer ?? null, hasLogo: !!p?.logoKey }}
      />
    </div>
  );
}
