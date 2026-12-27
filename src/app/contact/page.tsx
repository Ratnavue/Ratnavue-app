import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PAGE_SEO } from "@/lib/seo-copy";
import { pageMetadata } from "@/lib/seo";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { SocialProfileList } from "@/components/social/SocialLinks";
import { getCachedSocialProfiles } from "@/lib/social";
import { getMarket } from "@/lib/market";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: PAGE_SEO.contact.title,
    description: PAGE_SEO.contact.description,
  });
}

function Row({ title, body, email }: { title: string; body: string; email: string }) {
  return (
    <div className="mt-6 rounded-xl border border-border-subtle p-5">
      <h2 className="font-serif text-lg text-charcoal">{title}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-charcoal/70">{body}</p>
      <a href={`mailto:${email}`} className="mt-3 inline-block text-sm text-gold-deep underline hover:text-charcoal">
        {email}
      </a>
    </div>
  );
}

export default async function ContactPage() {
  const socialProfiles = await getCachedSocialProfiles(await getMarket());
  const [t, tCrumb] = await Promise.all([getTranslations("contact"), getTranslations("breadcrumb")]);

  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-10 sm:px-8">
      <Breadcrumbs items={[{ label: tCrumb("home"), href: "/" }, { label: t("crumb") }]} />
      <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
      <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("title")}</h1>
      <p className="mt-4 text-sm text-charcoal/60">
        {t.rich("intro", { b: (chunks) => <strong>{chunks}</strong> })}
      </p>

      <Row
        title={t("general")}
        body={t("generalBody")}
        email="info@ratnavue.com"
      />
      <Row
        title={t("orders")}
        body={t("ordersBody")}
        email="support@ratnavue.com"
      />
      <Row
        title={t("trade")}
        body={t("tradeBody")}
        email="sales@ratnavue.com"
      />

      {socialProfiles.length > 0 && (
        <section className="mt-10">
          <h2 className="font-serif text-2xl text-charcoal">{t("follow")}</h2>
          <p className="mt-1.5 text-sm text-charcoal/70">{t("followBody")}</p>
          <div className="mt-4">
            <SocialProfileList profiles={socialProfiles} />
          </div>
        </section>
      )}
    </div>
  );
}
