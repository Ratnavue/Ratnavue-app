import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "@/components/ui/MarketLink";
import { ResetPasswordForm } from "@/components/quote/ResetPasswordForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.reset");
  return { title: t("title") };
}

export default async function ResetPasswordPage({ searchParams }: PageProps<"/account/reset-password">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const t = await getTranslations("auth");

  return (
    <div className="mx-auto max-w-md px-5 pb-20 pt-10 sm:px-8">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
      <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("reset.title")}</h1>
      {token ? (
        <>
          <p className="mt-3 text-sm text-charcoal/65">{t("reset.intro")}</p>
          <div className="mt-8">
            <ResetPasswordForm token={token} />
          </div>
        </>
      ) : (
        <p className="mt-3 text-sm text-charcoal/65">
          {t.rich("reset.missing", {
            link: (chunks) => (
              <Link href="/account/forgot-password" className="underline hover:text-charcoal">
                {chunks}
              </Link>
            ),
          })}
        </p>
      )}
    </div>
  );
}
