import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { hasStaffArea, marketFilterFor } from "@/lib/rbac";
import { getMasterData } from "@/lib/catalog";
import { getActiveShippingWeightTiers } from "@/lib/shipping";
import { GemstoneForm } from "@/components/admin/GemstoneForm";
import { BackLink } from "@/components/admin/BackLink";
import { getNewListingLedger } from "@/lib/trade";
import { getCollectionPickerData } from "@/lib/collection-membership";

export default async function NewGemstonePage({ searchParams }: PageProps<"/admin/gems/new">) {
  const [session, t] = await Promise.all([auth(), getTranslations("admin.catalog.gems")]);
  const user = session?.user;
  if (!user || !hasStaffArea(user, "catalog")) notFound();
  const scopedMarket = marketFilterFor(user);
  const [{ minerals, cuts, clarityGrades, treatments, origins, certificationLabs, specialties }, shippingWeightTiers] = await Promise.all([
    getMasterData(),
    getActiveShippingWeightTiers(),
  ]);
  const sp = await searchParams;
  const defaultMarket = scopedMarket ?? (sp.market === "lk" ? "lk" : "intl");
  // ?lot= and ?item= come from a lot's "Register a gem" button.
  const ledger = user.role === "ADMIN" ? await getNewListingLedger(sp) : undefined;
  const collections = await getCollectionPickerData();

  return (
    <div>
      <BackLink href="/admin/gems" label={t("back")} />
      <h1 className="font-serif text-3xl text-charcoal">{defaultMarket === "lk" ? t("newLk") : t("newIntl")}</h1>
      <div className="mt-6">
        <GemstoneForm
          minerals={minerals}
          cuts={cuts}
          clarityGrades={clarityGrades}
          treatments={treatments}
          origins={origins}
          certificationLabs={certificationLabs}
          specialties={specialties}
          shippingWeightTiers={shippingWeightTiers}
          defaultMarket={defaultMarket}
          staff={user.role === "STAFF"}
          lockMarket={!!scopedMarket}
          ledger={ledger}
          collections={collections}
        />
      </div>
      <p className="mt-4 text-xs text-charcoal/50">{t("newHint")}</p>
    </div>
  );
}
