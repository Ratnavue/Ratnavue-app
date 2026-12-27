import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "@/components/quote/ForgotPasswordForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.forgot");
  return { title: t("metaTitle") };
}

export default async function ForgotPasswordPage() {
  const t = await getTranslations("auth");
  return (
    <div className="mx-auto max-w-md px-5 pb-20 pt-10 sm:px-8">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
      <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("forgot.title")}</h1>
      <p className="mt-3 text-sm text-charcoal/65">{t("forgot.intro")}</p>
      <div className="mt-8">
        <ForgotPasswordForm />
      </div>
    </div>
  );
}
