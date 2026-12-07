import { BackLink } from "@/components/admin/BackLink";
import { SaleForm } from "@/components/admin/ledger/SaleForm";
import { getCustomerOptions, getLatestRates, getNewListingLedger } from "@/lib/trade";
import { todayInColombo } from "@/lib/trade-shared";

// ?customer=, ?lot= and ?item= come from those pages' "Record a sale" buttons.
export default async function NewSalePage({ searchParams }: PageProps<"/admin/ledger/new">) {
  const sp = await searchParams;
  const [customers, ledger, latestRates] = await Promise.all([getCustomerOptions(), getNewListingLedger(sp), getLatestRates()]);
  const lotId = ledger.sources[0]?.lotId;
  return (
    <div>
      <BackLink href={lotId ? `/admin/lots/${lotId}` : "/admin/ledger"} label={lotId ? "Back to the lot" : "Back to Ledger"} />
      <h1 className="font-serif text-3xl text-charcoal">Record a sale</h1>
      <p className="mt-1 text-sm text-charcoal/65">Private: the customer never sees it.</p>
      <div className="mt-6">
        <SaleForm
          customers={customers}
          stock={ledger.stock}
          lkrPerUsd={ledger.lkrPerUsd}
          latestRates={latestRates}
          sources={ledger.sources}
          expenseTypes={ledger.expenseTypes}
          today={todayInColombo()}
          defaultCustomerId={customers.find((c) => c.id === sp.customer)?.id}
        />
      </div>
    </div>
  );
}
