import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { hasStaffArea, marketFilterFor } from "@/lib/rbac";
import { JewelryForm } from "@/components/admin/JewelryForm";
import { getActiveShippingWeightTiers } from "@/lib/shipping";
import { BackLink } from "@/components/admin/BackLink";
import { getNewListingLedger } from "@/lib/trade";
import { getCollectionPickerData } from "@/lib/collection-membership";

export default async function NewJewelryPage({ searchParams }: PageProps<"/admin/jewelry/new">) {
  const [session, t] = await Promise.all([auth(), getTranslations("admin.catalog.jewelry")]);
  const user = session?.user;
  if (!user || !hasStaffArea(user, "catalog")) notFound();
  const scopedMarket = marketFilterFor(user);
  const [sp, shippingWeightTiers] = await Promise.all([searchParams, getActiveShippingWeightTiers()]);
  const defaultMarket = scopedMarket ?? (sp.market === "lk" ? "lk" : "intl");
  // ?lot= and ?item= come from a lot's "Register jewelry" button.
  const ledger = user.role === "ADMIN" ? await getNewListingLedger(sp) : undefined;
  const collections = await getCollectionPickerData();

  return (
    <div>
      <BackLink href="/admin/jewelry" label={t("back")} />
      <h1 className="font-serif text-3xl text-charcoal">{defaultMarket === "lk" ? t("newLk") : t("newIntl")}</h1>
      <div className="mt-6">
        <JewelryForm defaultMarket={defaultMarket} shippingWeightTiers={shippingWeightTiers} staff={user.role === "STAFF"} lockMarket={!!scopedMarket} ledger={ledger} collections={collections} />
      </div>
    </div>
  );
}
