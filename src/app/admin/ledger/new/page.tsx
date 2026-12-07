import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { SaleForm } from "@/components/admin/ledger/SaleForm";
import { getCustomerOptions, getExpenseTypes, getLotOptions } from "@/lib/trade";
import { todayInColombo } from "@/lib/trade-shared";

// ?customer= and ?lot= come from those pages' "Record a sale" buttons.
export default async function NewSalePage({ searchParams }: PageProps<"/admin/ledger/new">) {
  const sp = await searchParams;
  const [customers, lots, expenseTypes, lot] = await Promise.all([
    getCustomerOptions(),
    getLotOptions(),
    getExpenseTypes(),
    typeof sp.lot === "string" ? prisma.stockLot.findUnique({ where: { id: sp.lot }, select: { id: true, currency: true } }) : null,
  ]);
  return (
    <div>
      <BackLink href={lot ? `/admin/lots/${lot.id}` : "/admin/ledger"} label={lot ? "Back to the lot" : "Back to Ledger"} />
      <h1 className="font-serif text-3xl text-charcoal">Record a sale</h1>
      <p className="mt-1 text-sm text-charcoal/65">Private: the customer never sees it.</p>
      <div className="mt-6">
        <SaleForm
          customers={customers}
          lots={lots}
          expenseTypes={expenseTypes}
          today={todayInColombo()}
          defaultCustomerId={customers.find((c) => c.id === sp.customer)?.id}
          defaultLotId={lot?.id}
          defaultCurrency={lot?.currency}
        />
      </div>
    </div>
  );
}
