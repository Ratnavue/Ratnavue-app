import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { ExpenseTypesManager } from "@/components/admin/ledger/Expenses";

// No params or cookies are read here, so without this the list would be
// fixed at build time.
export const dynamic = "force-dynamic";

export default async function ExpenseTypesPage() {
  const types = await prisma.expenseType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, groupName: true } });
  const t = await getTranslations("admin.ledger.costTypes");
  return (
    <div>
      <BackLink href="/admin/ledger" label={t("back")} />
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mb-5 mt-1 max-w-prose text-sm text-charcoal/65">{t("intro")}</p>
      <ExpenseTypesManager types={types} />
    </div>
  );
}
