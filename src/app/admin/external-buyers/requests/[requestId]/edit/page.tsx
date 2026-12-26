import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { RequestForm } from "@/components/admin/external-buyers/RequestForm";
import { requestSuggestions } from "@/lib/external-buyers";
import { auth } from "@/lib/auth";
import { loadSupplierMatchData } from "@/lib/supplier-match-data";
import { toDateInput, todayInColombo } from "@/lib/trade-shared";

export default async function EditExternalRequestPage({ params }: PageProps<"/admin/external-buyers/requests/[requestId]/edit">) {
  const [{ requestId }, t] = await Promise.all([params, getTranslations("externalBuyers")]);
  const [request, suggestions] = await Promise.all([
    prisma.externalRequest.findUnique({ where: { id: requestId }, include: { buyer: { select: { name: true } }, items: { orderBy: { sortOrder: "asc" } } } }),
    requestSuggestions(),
  ]);
  // Suppliers' contacts and pages are the admin's; staff see the names and reasons.
  const isAdmin = (await auth())?.user?.role === "ADMIN";
  const match = await loadSupplierMatchData(isAdmin);
  const matchData = { suppliers: match.suppliers, contacts: isAdmin ? match.contacts : null, linkSuppliers: isAdmin };
  if (!request) notFound();
  const back = `/admin/external-buyers/requests/${request.id}`;
  return (
    <div>
      <BackLink href={back} label={t("backToRequest")} />
      <h1 className="mb-6 font-serif text-3xl text-charcoal">{t("editRequestOf", { name: request.buyer.name })}</h1>
      <RequestForm
        buyerId={request.buyerId}
        today={todayInColombo()}
        suggestions={suggestions}
        cancelHref={back}
        matchData={matchData}
        initial={{
          id: request.id,
          title: request.title,
          openedOn: toDateInput(request.openedOn),
          status: request.status,
          budget: request.budget == null ? "" : String(Number(request.budget)),
          budgetCurrency: request.budgetCurrency,
          note: request.note,
          items: request.items.map((i) => ({ variety: i.variety, amount: String(Number(i.amount)), unit: i.unit, shape: i.shape ?? "", clarity: i.clarity ?? "", pieceWeight: i.pieceWeight == null ? "" : String(Number(i.pieceWeight)), heat: i.heat ?? "" })),
        }}
      />
    </div>
  );
}
