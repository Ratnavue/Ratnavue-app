import type { Metadata } from "next";
import { PAGE_SEO } from "@/lib/seo-copy";
import { pageMetadata } from "@/lib/seo";
import { getLocale, getTranslations } from "next-intl/server";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import Link from "@/components/ui/MarketLink";
import { CookieSettingsLink } from "@/components/layout/CookieSettingsLink";

// What the site actually does with personal data. Keep it in step with the
// code: a new cookie, outside service or kind of data collected belongs here
// too (the cookie list mirrors lib/*-shared.ts and lib/consent-shared.ts).
const LAST_UPDATED = new Date("2026-12-11T00:00:00Z");

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: PAGE_SEO.privacy.title,
    description: PAGE_SEO.privacy.description,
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

const linkClass = "text-gold-deep underline hover:text-charcoal";

// [cookie name, purpose key, lasts key] — purposes and durations are under
// legal.privacy.cookieRows / legal.privacy.lasts in messages/*.json.
const NECESSARY_COOKIES: [name: string, purpose: string, lasts: string][] = [
  ["authjs.session-token", "session", "hourRenewed"],
  ["ratnavue-store-choice", "store", "year"],
  ["ratnavue-theme", "theme", "year"],
  ["NEXT_LOCALE", "locale", "year"],
  ["rv_lite", "lite", "year"],
  ["rv_consent", "consent", "sixMonths"],
  ["ref_code", "ref", "thirtyDays"],
  ["sales_ref", "salesRef", "day"],
];

const USES = ["orders", "account", "messages", "emails", "security", "improve", "records"] as const;
const PROVIDERS = ["vercel", "supabase", "resend", "google", "payhere", "couriers"] as const;
const RIGHTS = ["copy", "correct", "delete", "object"] as const;

export default async function PrivacyPage() {
  const [t, tLegal, tCrumb, locale] = await Promise.all([getTranslations("legal.privacy"), getTranslations("legal"), getTranslations("breadcrumb"), getLocale()]);
  const b = (chunks: React.ReactNode) => <strong>{chunks}</strong>;
  const contact = (chunks: React.ReactNode) => (
    <Link href="/contact" className={linkClass}>
      {chunks}
    </Link>
  );
  const date = LAST_UPDATED.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const head = { name: t("cookieHead.name"), purpose: t("cookieHead.purpose"), lasts: t("cookieHead.lasts") };
  const rows = (list: [string, string, string][]): [string, string, string][] => list.map(([name, purpose, lasts]) => [name, t(`cookieRows.${purpose}`), t(`lasts.${lasts}`)]);

  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-10 sm:px-8">
      <Breadcrumbs items={[{ label: tCrumb("home"), href: "/" }, { label: t("title") }]} />
      <p className="text-xs uppercase tracking-widest text-gold-deep">{tLegal("kicker")}</p>
      <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("title")}</h1>
      <p className="mt-4 text-sm text-charcoal/60">{t("intro", { date })}</p>
      {locale !== "en" && <p className="mt-2 text-xs italic text-charcoal/55">{tLegal("translationNote")}</p>}

      <Section title={t("who")}>
        <p>{t.rich("whoBody", { contact })}</p>
      </Section>

      <Section title={t("collect")}>
        <p>{t.rich("collectAccount", { b })}</p>
        <p>{t.rich("collectOrders", { b })}</p>
        <p>{t.rich("collectSent", { b })}</p>
        <p>{t.rich("collectVisits", { b })}</p>
        <p>{t.rich("collectSecurity", { b })}</p>
        <p>{t.rich("collectTryOn", { b })}</p>
      </Section>

      <Section title={t("use")}>
        <ul className="list-disc space-y-1.5 pl-5">
          {USES.map((key) => (
            <li key={key}>{t(`useList.${key}`)}</li>
          ))}
        </ul>
        <p>{t("noSelling")}</p>
        <p>{t("grounds")}</p>
      </Section>

      <Section title={t("others")}>
        <p>{t("othersIntro")}</p>
        <ul className="list-disc space-y-1.5 pl-5">
          {PROVIDERS.map((key) => (
            <li key={key}>{t.rich(`othersList.${key}`, { b })}</li>
          ))}
        </ul>
        <p>{t("othersLaw")}</p>
      </Section>

      <Section title={t("stored")}>
        <p>{t("storedBody")}</p>
      </Section>

      <Section title={t("cookies")}>
        <p>{t("cookiesIntro")}</p>
        <CookieTable head={head} rows={rows(NECESSARY_COOKIES)} />
        <p>{t("cookiesVisits")}</p>
        <CookieTable head={head} rows={rows([["rv_vid", "visitor", "year"]])} />
        <p>{t.rich("cookiesChange", { settings: () => <CookieSettingsLink className={linkClass} /> })}</p>
      </Section>

      <Section title={t("keep")}>
        <p>{t("keepBody")}</p>
      </Section>

      <Section title={t("rights")}>
        <p>
          {t.rich("rightsIntro", {
            account: (chunks) => (
              <Link href="/account" className={linkClass}>
                {chunks}
              </Link>
            ),
          })}
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          {RIGHTS.map((key) => (
            <li key={key}>{t(`rightsList.${key}`)}</li>
          ))}
        </ul>
        <p>{t.rich("rightsHow", { contact })}</p>
      </Section>

      <Section title={t("children")}>
        <p>{t("childrenBody")}</p>
      </Section>

      <Section title={t("changes")}>
        <p>{t("changesBody")}</p>
      </Section>
    </div>
  );
}

function CookieTable({ head, rows }: { head: { name: string; purpose: string; lasts: string }; rows: [string, string, string][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-wide text-charcoal/55">
            <th className="py-2 pr-4 font-normal">{head.name}</th>
            <th className="py-2 pr-4 font-normal">{head.purpose}</th>
            <th className="py-2 font-normal">{head.lasts}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, purpose, lasts]) => (
            <tr key={name} className="border-t border-border-subtle align-top">
              <td className="py-2 pr-4 font-mono text-xs text-charcoal">{name}</td>
              <td className="py-2 pr-4">{purpose}</td>
              <td className="whitespace-nowrap py-2">{lasts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
