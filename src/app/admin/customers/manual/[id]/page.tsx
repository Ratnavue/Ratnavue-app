import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { DeleteManualCustomer, ManualCustomerDialog, MergeWithAccount, UnlinkAccount } from "@/components/admin/ledger/ManualCustomerForms";
import { Panel, Stat } from "@/components/admin/ledger/Panel";
import { SALE_ROW, SalesTable } from "@/components/admin/ledger/SalesTable";
import { dealBalance, moneyByCurrency } from "@/lib/payments-shared";
import { saleResult } from "@/lib/trade-shared";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { ContactLinks } from "@/components/admin/ContactLinks";

export default async function ManualCustomerPage({ params }: PageProps<"/admin/customers/manual/[id]">) {
  const { id } = await params;
  const customer = await prisma.manualCustomer.findUnique({
    where: { id },
    include: { user: { select: { id: true, name: true, email: true } }, sales: { orderBy: { soldAt: "desc" }, include: SALE_ROW } },
  });
  if (!customer) notFound();
  const balances = customer.sales.map(dealBalance);
  const owed = balances.filter((b) => b.owed !== 0);
  const [t, tType] = await Promise.all([getTranslations("admin.people.manualDetail"), getTranslations("admin.people.customerType")]);

  return (
    <div className="max-w-4xl">
      <BackLink href="/admin/customers/manual" label={t("back")} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-3xl text-charcoal [overflow-wrap:anywhere]">{customer.name}</h1>
          <Badge className="border-border-subtle bg-charcoal/5 text-charcoal/75">{tType("MANUAL")}</Badge>
        </div>
        <ManualCustomerDialog key={customer.updatedAt.getTime()} initial={{ id: customer.id, name: customer.name, email: customer.email, phone: customer.phone, whatsapp: customer.whatsapp, note: customer.note }} />
      </div>
      <p className="mt-2 text-sm text-charcoal/75">{customer.email || customer.phone || customer.whatsapp ? <ContactLinks phone={customer.phone} whatsapp={customer.whatsapp} email={customer.email} /> : t("noContact")}</p>
      {customer.note && <p className="mt-3 whitespace-pre-line text-sm text-charcoal/75">{customer.note}</p>}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label={t("owes")} value={moneyByCurrency(owed.map((b) => ({ amount: b.owed, currency: b.currency })))} loss={owed.length > 0} />
        <Stat label={t("salesSoFar")} value={moneyByCurrency(customer.sales.map((s) => ({ amount: saleResult(s).money, currency: s.currency })))} hint={t("salesCount", { count: customer.sales.length })} />
      </div>

      <Panel className="mt-6" title={t("account")} hint={customer.user ? undefined : t("accountHint")}>
        {customer.user ? (
          <div className="flex flex-wrap items-baseline gap-3 text-sm text-charcoal">
            <span>{t.rich("mergedWith", { name: customer.user.name ?? customer.user.email, email: customer.user.email, link: (chunks) => <Link href={`/admin/customers/${customer.user!.id}`} className="text-gold-deep underline">{chunks}</Link> })}</span>
            <UnlinkAccount id={customer.id} />
          </div>
        ) : (
          <MergeWithAccount id={customer.id} name={customer.name} />
        )}
      </Panel>

      <Panel className="mt-6" title={t("sales")} hint={t("salesHint")} action={<LinkButton href={`/admin/ledger/new?customer=${customer.id}`} variant="gold" size="sm">{t("recordSale")}</LinkButton>}>
        <SalesTable sales={customer.sales} empty={t("noSales")} />
      </Panel>

      {customer.sales.length === 0 && <div className="mt-6"><DeleteManualCustomer id={customer.id} name={customer.name} /></div>}
    </div>
  );
}
