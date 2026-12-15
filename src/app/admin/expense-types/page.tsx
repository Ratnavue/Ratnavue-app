import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { ExpenseTypesManager } from "@/components/admin/ledger/Expenses";

// No params or cookies are read here, so without this the list would be
// fixed at build time.
export const dynamic = "force-dynamic";

export default async function ExpenseTypesPage() {
  const types = await prisma.expenseType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, groupName: true } });
  return (
    <div>
      <BackLink href="/admin/ledger" label="Back to Ledger" />
      <h1 className="font-serif text-3xl text-charcoal">Cost types</h1>
      <p className="mb-5 mt-1 max-w-prose text-sm text-charcoal/65">
        The choices in every cost dropdown: expenses (general, on a sale or lot, making costs) and a listing&apos;s cost
        breakdown, grouped as below. Add your own under any group. Renaming one renames it on what&apos;s already
        recorded too; removing one only takes it off the list.
      </p>
      <ExpenseTypesManager types={types} />
    </div>
  );
}
