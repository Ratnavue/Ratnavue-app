import { getTranslations } from "next-intl/server";
import { BackLink } from "@/components/admin/BackLink";
import { ManualSaleForm } from "@/components/admin/ManualSaleForm";

export default async function NewManualSalePage() {
  const t = await getTranslations("admin.orders.manual");
  return (
    <div>
      <BackLink href="/admin/orders" label={t("back")} />
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-1 text-sm text-charcoal/60">{t("intro")}</p>
      <div className="mt-6">
        <ManualSaleForm />
      </div>
    </div>
  );
}
