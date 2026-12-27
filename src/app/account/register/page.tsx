import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RegisterForm } from "@/components/quote/RegisterForm";
import { safeCallbackPath } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.register");
  return { title: t("metaTitle") };
}

export default async function RegisterPage({ searchParams }: PageProps<"/account/register">) {
  const sp = await searchParams;
  // See login/page.tsx — same open-redirect sanitization, same reasoning.
  const callbackUrl = safeCallbackPath(sp.callbackUrl);
  const t = await getTranslations("auth");

  return (
    <div className="mx-auto max-w-md px-5 pb-20 pt-10 sm:px-8">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
      <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("register.title")}</h1>
      <p className="mt-3 text-sm text-charcoal/65">{t("register.intro")}</p>
      <div className="mt-8">
        <RegisterForm callbackUrl={callbackUrl} />
      </div>
    </div>
  );
}
