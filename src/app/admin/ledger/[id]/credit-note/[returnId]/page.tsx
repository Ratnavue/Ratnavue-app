import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { DocumentFrame, DocumentParty, DocumentTable } from "@/components/admin/DocumentFrame";
import { creditNoteCode, dealCurrency, dealMoney, type ReturnedStone } from "@/lib/payments-shared";
import { formatQuantity } from "@/lib/stock-shared";
import { ledgerDate, saleCode } from "@/lib/trade-shared";

export async function generateMetadata({ params }: PageProps<"/admin/ledger/[id]/credit-note/[returnId]">): Promise<Metadata> {
  const found = await prisma.tradeReturn.findUnique({ where: { id: (await params).returnId }, select: { number: true } });
  return { title: { absolute: found ? creditNoteCode(found.number) : "Credit note" } };
}

export default async function CreditNotePage({ params }: PageProps<"/admin/ledger/[id]/credit-note/[returnId]">) {
  const { id, returnId } = await params;
  const found = await prisma.tradeReturn.findFirst({ where: { id: returnId, saleId: id }, include: { sale: { include: { customer: true } }, payments: { select: { amount: true } } } });
  if (!found) notFound();
  const { sale } = found;
  const money = (v: number) => dealMoney(v, dealCurrency(sale));
  const stones = found.stones as unknown as ReturnedStone[];
  const givenBack = -found.payments.reduce((n, p) => n + p.amount, 0);

  return (
    <DocumentFrame kind="Credit note" reference={creditNoteCode(found.number)} dates={[ledgerDate(found.returnedOn), `For sale ${saleCode(sale.number)}`]} backHref={`/admin/ledger/${sale.id}`} backLabel="Back to the sale">
      {sale.customer && <DocumentParty label="Credited to" name={sale.customer.name} details={[sale.customer.email, sale.customer.phone]} />}
      <DocumentTable
        items={[{ label: `Returned: ${sale.description}`, detail: found.reason, quantity: stones.map((s) => formatQuantity(s.quantity, s.unit)).join(" + "), amount: money(found.amount) }]}
        totals={[...(givenBack > 0 ? [{ label: "Given back", value: money(givenBack) }] : []), { label: "Credit", value: money(found.amount) }]}
      />
    </DocumentFrame>
  );
}
