import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PAGE_SEO } from "@/lib/seo-copy";
import { pageMetadata } from "@/lib/seo";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { RING_SIZES } from "@/lib/ring-sizes";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: PAGE_SEO.sizeGuide.title,
    description: PAGE_SEO.sizeGuide.description,
  });
}

// name: a key under sizeGuide.necklace (its "…At" twin says where it falls).
const NECKLACE_LENGTHS: { name: string; inches: string }[] = [
  { name: "choker", inches: "14–16\"" },
  { name: "princess", inches: "17–19\"" },
  { name: "matinee", inches: "20–24\"" },
  { name: "opera", inches: "28–36\"" },
  { name: "rope", inches: "36\"+" },
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-10 scroll-mt-24">
      <h2 className="font-serif text-xl text-charcoal">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-charcoal/75">{children}</div>
    </section>
  );
}

export default async function SizeGuidePage() {
  const [t, tCrumb] = await Promise.all([getTranslations("sizeGuide"), getTranslations("breadcrumb")]);
  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-10 sm:px-8">
      <Breadcrumbs items={[{ label: tCrumb("home"), href: "/" }, { label: t("crumb") }]} />
      <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
      <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("title")}</h1>
      <p className="mt-4 text-sm text-charcoal/60">
        {t("intro")}
      </p>

      <Section id="rings" title={t("rings")}>
        <p>{t("ringsP1")}</p>
        <p>{t("ringsP2")}</p>
        <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border-subtle bg-ivory-soft text-xs uppercase tracking-wide text-charcoal/65">
                <th className="px-4 py-2 font-medium">US</th>
                <th className="px-4 py-2 font-medium">UK</th>
                <th className="px-4 py-2 font-medium">EU</th>
                <th className="px-4 py-2 font-medium">{t("diameter")}</th>
                <th className="px-4 py-2 font-medium">{t("circumference")}</th>
              </tr>
            </thead>
            <tbody>
              {RING_SIZES.map((row) => (
                <tr key={row.us} className="border-b border-border-subtle last:border-0">
                  <td className="px-4 py-2 text-charcoal">{row.us}</td>
                  <td className="px-4 py-2 text-charcoal">{row.uk}</td>
                  <td className="px-4 py-2 text-charcoal">{row.eu}</td>
                  <td className="px-4 py-2 text-charcoal">{row.diameterMm.toFixed(1)}</td>
                  <td className="px-4 py-2 text-charcoal">{row.circumferenceMm.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-charcoal/60">
          {t("ringsNote")}
        </p>
      </Section>

      <Section id="necklaces" title={t("necklaces")}>
        <p>{t("necklacesP")}</p>
        <div className="mt-4 overflow-x-auto rounded-xl border border-border-subtle">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border-subtle bg-ivory-soft text-xs uppercase tracking-wide text-charcoal/65">
                <th className="px-4 py-2 font-medium">{t("style")}</th>
                <th className="px-4 py-2 font-medium">{t("length")}</th>
                <th className="px-4 py-2 font-medium">{t("fallsAt")}</th>
              </tr>
            </thead>
            <tbody>
              {NECKLACE_LENGTHS.map((row) => (
                <tr key={row.name} className="border-b border-border-subtle last:border-0">
                  <td className="px-4 py-2 text-charcoal">{t(`necklace.${row.name}`)}</td>
                  <td className="px-4 py-2 text-charcoal">{row.inches}</td>
                  <td className="px-4 py-2 text-charcoal">{t(`necklace.${row.name}At`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="bracelets" title={t("bracelets")}>
        <p>{t("braceletsP")}</p>
      </Section>
    </div>
  );
}
