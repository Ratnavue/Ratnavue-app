import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { ExpenseTypesManager } from "@/components/admin/ledger/Expenses";

// No params or cookies are read here, so without this the list would be
// fixed at build time.
export const dynamic = "force-dynamic";

export default async function ExpenseTypesPage() {
  const types = await prisma.expenseType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } });
  return (
    <div>
      <BackLink href="/admin/ledger" label="Back to Ledger" />
      <h1 className="font-serif text-3xl text-charcoal">Expense types</h1>
      <p className="mb-5 mt-1 max-w-prose text-sm text-charcoal/65">
        Suggested when you add an expense to a sale, a lot or the business, and when you break down what a stone cost.
        Renaming or removing one doesn&apos;t change what&apos;s already recorded.
      </p>
      <ExpenseTypesManager types={types} />
    </div>
  );
}
