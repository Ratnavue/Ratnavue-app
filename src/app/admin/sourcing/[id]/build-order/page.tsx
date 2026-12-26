import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { getMasterData } from "@/lib/catalog";
import { BackLink } from "@/components/admin/BackLink";
import { SourcingOrderBuilder } from "@/components/admin/SourcingOrderBuilder";

export default async function BuildSourcingOrderPage({ params }: PageProps<"/admin/sourcing/[id]/build-order">) {
  const { id } = await params;
  const [request, masterData, t] = await Promise.all([
    prisma.sourcingRequest.findUnique({ where: { id }, include: { user: true, order: true } }),
    getMasterData(),
    getTranslations("admin.requests.builder"),
  ]);
  if (!request) notFound();
  // Already built (idempotent, same as ensureOrderForSourcing/
  // ensureOrderForQuote) — nothing left to do here.
  if (request.order) redirect(`/admin/orders/${request.order.id}`);

  return (
    <div>
      <BackLink href={`/admin/sourcing/${id}`} label={t("back")} />
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-1 text-sm text-charcoal/60">
        {t("intro", { name: request.user.name ?? request.user.email, request: request.mineralDescription })}
      </p>
      <div className="mt-6">
        <SourcingOrderBuilder
          sourcingRequestId={request.id}
          minerals={masterData.minerals.map((m) => ({ id: m.id, name: m.name }))}
          cuts={masterData.cuts.map((c) => ({ id: c.id, name: c.name }))}
          clarityGrades={masterData.clarityGrades.map((c) => ({ id: c.id, name: c.name }))}
          treatments={masterData.treatments.map((t) => ({ id: t.id, name: t.name }))}
          origins={masterData.origins.map((o) => ({ id: o.id, name: o.name }))}
        />
      </div>
    </div>
  );
}
