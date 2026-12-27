import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { signOutAction } from "@/actions/auth";
import { Button } from "@/components/ui/Button";
import Link from "@/components/ui/MarketLink";
import { FormBusy } from "@/components/layout/BusyOverlay";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.disabled");
  return { title: t("metaTitle"), robots: { index: false } };
}

export default async function AccountDisabledPage() {
  const t = await getTranslations("auth.disabled");
  return (
    <div className="mx-auto max-w-md px-4 pb-24 pt-10 text-center">
      <h1 className="font-serif text-3xl text-charcoal">{t("title")}</h1>
      <p className="mt-3 text-sm text-charcoal/70">
        {t.rich("body", {
          link: (chunks) => (
            <Link href="/contact" className="text-gold-deep underline hover:text-charcoal">{chunks}</Link>
          ),
        })}
      </p>
      <form action={signOutAction} className="mt-6">
        <FormBusy />
        <Button type="submit" variant="outline">{t("signOut")}</Button>
      </form>
    </div>
  );
}
