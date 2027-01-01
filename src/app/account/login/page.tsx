import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LoginForm } from "@/components/quote/LoginForm";
import { safeCallbackPath } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.login");
  return { title: t("title") };
}

export default async function LoginPage({ searchParams }: PageProps<"/account/login">) {
  const sp = await searchParams;
  // Sanitized here too (the server action sanitizes it again before
  // actually redirecting — see authenticateWithCredentials) so the hidden
  // form field never carries an attacker-supplied absolute URL in the
  // first place, in case anything else ever reads this prop later.
  const callbackUrl = safeCallbackPath(sp.callbackUrl);
  const t = await getTranslations("auth");
  const googleEnabled = !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

  return (
    <div className="mx-auto max-w-md px-5 pb-20 pt-10 sm:px-8">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
      <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("login.title")}</h1>
      <p className="mt-3 text-sm text-charcoal/65">{t("login.intro")}</p>
      {/* Google can't ask for the authenticator code (lib/auth.ts's signIn callback). */}
      {sp.error === "authenticator" && <p role="alert" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t("authenticator.useGoogle")}</p>}
      <div className="mt-8">
        <LoginForm callbackUrl={callbackUrl} googleEnabled={googleEnabled} />
      </div>
    </div>
  );
}
