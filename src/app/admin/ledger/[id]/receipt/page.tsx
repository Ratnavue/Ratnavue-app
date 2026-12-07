import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { DocumentFrame, DocumentParty, DocumentTable } from "@/components/admin/DocumentFrame";
import { dealBalance, dealMoney, methodLabel } from "@/lib/payments-shared";
import { formatQuantity } from "@/lib/stock-shared";
import { ledgerDate, saleCode } from "@/lib/trade-shared";

// `absolute`: the title is what "Save as PDF" names the file.
export async function generateMetadata({ params }: PageProps<"/admin/ledger/[id]/receipt">): Promise<Metadata> {
  const sale = await prisma.tradeSale.findUnique({ where: { id: (await params).id }, select: { number: true } });
  return { title: { absolute: sale ? saleCode(sale.number) : "Receipt" } };
}

/** An invoice while money is owed, a receipt once it's paid. Only what the
 * customer should see: never costs, profit, notes or which lot it came from. */
export default async function SaleReceiptPage({ params }: PageProps<"/admin/ledger/[id]/receipt">) {
  const { id } = await params;
  const sale = await prisma.tradeSale.findUnique({
    where: { id },
    include: {
      customer: true,
      stockUses: { orderBy: { createdAt: "asc" }, select: { quantity: true, item: { select: { unit: true } } } },
      receivedLots: { orderBy: { number: "asc" }, select: { name: true } },
      payments: { orderBy: [{ paidOn: "asc" }, { createdAt: "asc" }] },
      returns: { select: { amount: true } },
    },
  });
  if (!sale) notFound();
  const balance = dealBalance(sale);
  const money = (v: number) => dealMoney(v, balance.currency);
  const invoice = balance.owed > 0;
  const quantity = sale.stockUses.length > 0 ? sale.stockUses.map((u) => formatQuantity(u.quantity, u.item.unit)).join(" + ") : sale.quantity ? `${sale.quantity} pcs` : "1";

  return (
    <DocumentFrame
      kind={invoice ? "Invoice" : "Receipt"}
      reference={saleCode(sale.number)}
      dates={[ledgerDate(sale.soldAt), ...(invoice && sale.dueOn ? [`Due by ${ledgerDate(sale.dueOn)}`] : [])]}
      backHref={`/admin/ledger/${sale.id}`}
      backLabel="Back to the sale"
      showFooter
    >
      {sale.customer && <DocumentParty label={invoice ? "Billed to" : "Received from"} name={sale.customer.name} details={[sale.customer.email, sale.customer.phone]} />}
      <DocumentTable
        items={[{ label: sale.kind === "COMMISSION" ? `Commission: ${sale.description}` : sale.description, quantity, amount: money(balance.total) }]}
        totals={[
          ...(balance.returned > 0 || invoice ? [{ label: "Price", value: money(balance.total) }] : []),
          ...(balance.returned > 0 ? [{ label: "Returned", value: money(-balance.returned) }] : []),
          ...(invoice ? [{ label: "Paid so far", value: money(balance.paid) }, { label: "Still to pay", value: money(balance.owed) }] : [{ label: "Paid", value: money(balance.paid) }]),
        ]}
      />
      {sale.receivedLots.length > 0 && <p className="mt-8 text-sm text-charcoal/75">Also received in exchange: {sale.receivedLots.map((l) => l.name).join(", ")}.</p>}
      {sale.payments.length > 0 && (
        <div className="mt-8">
          <p className="text-xs uppercase tracking-wide text-charcoal/60">Payments</p>
          <ul className="mt-2 space-y-1 text-sm text-charcoal/75">
            {sale.payments.map((p) => <li key={p.id}>{[ledgerDate(p.paidOn), p.amount < 0 ? `${money(-p.amount)} given back` : money(p.amount), methodLabel(p.method), p.reference].filter(Boolean).join(" · ")}</li>)}
          </ul>
        </div>
      )}
    </DocumentFrame>
  );
}
