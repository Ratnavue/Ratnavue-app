import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { DeleteManualCustomer, ManualCustomerDialog, MergeWithAccount, UnlinkAccount } from "@/components/admin/ledger/ManualCustomerForms";
import { Panel } from "@/components/admin/ledger/Panel";
import { SALE_ROW, SalesTable } from "@/components/admin/ledger/SalesTable";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";

export default async function ManualCustomerPage({ params }: PageProps<"/admin/customers/manual/[id]">) {
  const { id } = await params;
  const customer = await prisma.manualCustomer.findUnique({
    where: { id },
    include: { user: { select: { id: true, name: true, email: true } }, sales: { orderBy: { soldAt: "desc" }, include: SALE_ROW } },
  });
  if (!customer) notFound();

  return (
    <div className="max-w-4xl">
      <BackLink href="/admin/customers/manual" label="Back to Manual customers" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-3xl text-charcoal [overflow-wrap:anywhere]">{customer.name}</h1>
          <Badge className="border-border-subtle bg-charcoal/5 text-charcoal/75">Manual</Badge>
        </div>
        <ManualCustomerDialog key={customer.updatedAt.getTime()} initial={{ id: customer.id, name: customer.name, email: customer.email, phone: customer.phone, note: customer.note }} />
      </div>
      <p className="mt-2 text-sm text-charcoal/75">{[customer.email, customer.phone].filter(Boolean).join(" · ") || "No contact details"}</p>
      {customer.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/75">{customer.note}</p>}

      <Panel className="mt-6" title="Registered account" hint={customer.user ? undefined : "Merges by itself if they sign up with the same name and email. If they used different details, find the account here."}>
        {customer.user ? (
          <div className="flex flex-wrap items-baseline gap-3 text-sm text-charcoal">
            <span>Merged with <Link href={`/admin/customers/${customer.user.id}`} className="text-gold-deep underline">{customer.user.name ?? customer.user.email}</Link> ({customer.user.email})</span>
            <UnlinkAccount id={customer.id} />
          </div>
        ) : (
          <MergeWithAccount id={customer.id} name={customer.name} />
        )}
      </Panel>

      <Panel className="mt-6" title="Sales" hint="The customer never sees these, even after merging." action={<LinkButton href={`/admin/ledger/new?customer=${customer.id}`} variant="gold" size="sm">Record a sale</LinkButton>}>
        <SalesTable sales={customer.sales} empty="No sales yet." />
      </Panel>

      {customer.sales.length === 0 && <div className="mt-6"><DeleteManualCustomer id={customer.id} name={customer.name} /></div>}
    </div>
  );
}
