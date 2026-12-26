import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/admin/BackLink";
import { OwedList, type OwedRow } from "@/components/admin/ledger/OwedList";
import { Panel, Stat } from "@/components/admin/ledger/Panel";
import { moneyByCurrency } from "@/lib/payments-shared";
import { getOwedRows } from "@/lib/trade-payments";
import { todayInColombo } from "@/lib/trade-shared";

const total = (rows: OwedRow[]) => moneyByCurrency(rows.map((r) => ({ amount: Math.abs(r.deal.owed), currency: r.deal.currency })));

export default async function OwedPage() {
  const today = todayInColombo();
  const [{ toMe, toGiveBack, toSuppliers }, orders] = await Promise.all([getOwedRows(), prisma.order.count({ where: { status: "PENDING_PAYMENT" } })]);
  const late = (rows: OwedRow[]) => rows.filter((r) => r.dueOn && r.dueOn.getTime() < Date.parse(`${today}T00:00:00Z`));
  const iOwe = [...toSuppliers, ...toGiveBack];
  const [t, tCommon] = await Promise.all([getTranslations("admin.ledger.owed"), getTranslations("admin.common")]);

  return (
    <div className="max-w-5xl">
      <BackLink href="/admin" label={tCommon("backToDashboard")} />
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-1 max-w-prose text-sm text-charcoal/65">{t("intro")}</p>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("owedToYou")} value={total(toMe)} />
        <Stat label={t("late")} value={total(late(toMe))} loss={late(toMe).length > 0} />
        <Stat label={t("youOwe")} value={total(iOwe)} />
        <Stat label={t("late")} value={total(late(iOwe))} loss={late(iOwe).length > 0} />
      </div>

      <Panel className="mt-6" title={t("customers")}><OwedList rows={toMe} today={today} empty={t("nobodyOwes")} payLabel={t("theyPaid")} /></Panel>
      <Panel className="mt-6" title={t("suppliers")}><OwedList rows={toSuppliers} today={today} empty={t("oweNoSupplier")} payLabel={t("iPaid")} /></Panel>
      {toGiveBack.length > 0 && <Panel className="mt-6" title={t("giveBack")} hint={t("giveBackHint")}><OwedList rows={toGiveBack} today={today} empty="" payLabel={t("gaveBack")} /></Panel>}
      {orders > 0 && <p className="mt-6 text-sm text-charcoal/75">{t.rich("onlineOrders", { count: orders, link: (chunks) => <Link href="/admin/orders?status=PENDING_PAYMENT" className="text-gold-deep underline">{chunks}</Link> })}</p>}
    </div>
  );
}
