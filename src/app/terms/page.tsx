import type { Metadata } from "next";
import { PAGE_SEO } from "@/lib/seo-copy";
import { pageMetadata } from "@/lib/seo";
import { getLocale, getTranslations } from "next-intl/server";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import Link from "@/components/ui/MarketLink";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: PAGE_SEO.terms.title,
    description: PAGE_SEO.terms.description,
  });
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-serif text-xl text-charcoal">{title}</h2>
      <div className="mt-2 space-y-3 text-sm leading-relaxed text-charcoal/75">{children}</div>
    </section>
  );
}

export default async function TermsPage() {
  const [t, tLegal, tCrumb, locale] = await Promise.all([getTranslations("legal.terms"), getTranslations("legal"), getTranslations("breadcrumb"), getLocale()]);

  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-10 sm:px-8">
      <Breadcrumbs items={[{ label: tCrumb("home"), href: "/" }, { label: t("title") }]} />
      <p className="text-xs uppercase tracking-widest text-gold-deep">{tLegal("kicker")}</p>
      <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("title")}</h1>
      <p className="mt-4 text-sm text-charcoal/60">{t("intro")}</p>
      {locale !== "en" && <p className="mt-2 text-xs italic text-charcoal/55">{tLegal("translationNote")}</p>}

      <Section title={t("orders")}>
        <p>{t("ordersBody")}</p>
      </Section>

      <Section title={t("unique")}>
        <p>{t("uniqueBody")}</p>
      </Section>

      <Section title={t("shipping")}>
        <p>{t("shippingBody")}</p>
      </Section>

      <Section title={t("returns")}>
        <p>{t.rich("returnsBody", { b: (chunks) => <strong>{chunks}</strong> })}</p>
        <p>{t("returnsSoon")}</p>
      </Section>

      <Section title={t("auctions")}>
        <p>{t("auctionsBody")}</p>
      </Section>

      <Section title={t("rewards")}>
        <p>{t("rewardsBody")}</p>
      </Section>

      <Section title={t("conduct")}>
        <p>{t("conductBody")}</p>
      </Section>

      <Section title={t("changes")}>
        <p>{t("changesBody")}</p>
      </Section>

      <Section title={t("contact")}>
        <p>
          {t.rich("contactBody", {
            contact: (chunks) => (
              <Link href="/contact" className="text-gold-deep underline hover:text-charcoal">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </Section>
    </div>
  );
}
