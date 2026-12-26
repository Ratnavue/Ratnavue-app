import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { BusinessProfileForm } from "@/components/admin/ledger/BackOffice";

export default async function BusinessProfilePage() {
  const p = await prisma.businessProfile.findUnique({ where: { id: "default" } });
  const t = await getTranslations("admin.ledger.profilePage");
  return (
    <div>
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-1 mb-6 max-w-prose text-sm text-charcoal/65">{t("intro")}</p>
      <BusinessProfileForm
        key={p?.updatedAt.getTime()}
        initial={{ name: p?.name ?? null, tagline: p?.tagline ?? null, address: p?.address ?? null, phone: p?.phone ?? null, email: p?.email ?? null, website: p?.website ?? null, registrationNo: p?.registrationNo ?? null, taxNo: p?.taxNo ?? null, footer: p?.footer ?? null, hasLogo: !!p?.logoKey }}
      />
    </div>
  );
}
