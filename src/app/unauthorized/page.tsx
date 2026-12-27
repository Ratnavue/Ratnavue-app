import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GemMinerScene } from "@/components/illustrations/GemMinerScene";
import { LinkButton } from "@/components/ui/Button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("errorPages");
  return { title: t("deniedTitle"), robots: { index: false } };
}

export default async function UnauthorizedPage() {
  const t = await getTranslations("errorPages");
  return (
    <div className="flex min-h-[75dvh] items-center justify-center px-5 py-20 sm:px-8">
      <div className="mx-auto max-w-lg text-center">
        <GemMinerScene className="mx-auto h-44 w-auto sm:h-56" />
        <p className="mt-8 text-xs uppercase tracking-[0.3em] text-gold-deep">{t("deniedTitle")}</p>
        <h1 className="mt-3 font-serif text-3xl text-charcoal sm:text-4xl">{t("deniedHeading")}</h1>
        <p className="mt-4 text-charcoal/70">
          {t("deniedBody")}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <LinkButton href="/" variant="gold" size="lg">{t("backHome")}</LinkButton>
          <LinkButton href="/account" variant="outline" size="lg">{t("myAccount")}</LinkButton>
        </div>
      </div>
    </div>
  );
}
