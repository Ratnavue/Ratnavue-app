import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { RequestForm } from "@/components/admin/external-buyers/RequestForm";
import { requestSuggestions } from "@/lib/external-buyers";
import { auth } from "@/lib/auth";
import { loadSupplierMatchData } from "@/lib/supplier-match-data";
import { todayInColombo } from "@/lib/trade-shared";

export default async function NewExternalRequestPage({ params }: PageProps<"/admin/external-buyers/[id]/new-request">) {
  const [{ id }, t] = await Promise.all([params, getTranslations("externalBuyers")]);
  const [buyer, suggestions] = await Promise.all([
    prisma.externalBuyer.findUnique({ where: { id }, select: { id: true, name: true } }),
    requestSuggestions(),
  ]);
  // Suppliers' contacts and pages are the admin's; staff see the names and reasons.
  const isAdmin = (await auth())?.user?.role === "ADMIN";
  const match = await loadSupplierMatchData(isAdmin);
  const matchData = { suppliers: match.suppliers, contacts: isAdmin ? match.contacts : null, linkSuppliers: isAdmin };
  if (!buyer) notFound();
  const back = `/admin/external-buyers/${buyer.id}`;
  return (
    <div>
      <BackLink href={back} label={t("backTo", { name: buyer.name })} />
      <h1 className="mb-6 font-serif text-3xl text-charcoal">{t("newRequestFrom", { name: buyer.name })}</h1>
      <RequestForm buyerId={buyer.id} today={todayInColombo()} suggestions={suggestions} cancelHref={back} matchData={matchData} />
    </div>
  );
}
