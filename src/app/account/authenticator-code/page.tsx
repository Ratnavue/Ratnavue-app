import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "@/components/ui/MarketLink";
import { readTotpPending } from "@/lib/authenticator";
import { safeCallbackPath } from "@/lib/utils";
import { AuthenticatorCodeForm } from "@/components/quote/AuthenticatorCodeForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.authenticator");
  return { title: t("title"), robots: { index: false, follow: false } };
}

// The step after a right password for an account with an authenticator app
// on (lib/authenticator.ts): the app's code, or a backup code. Public: the
// visitor isn't signed in yet; the signed cookie says whose code this is.
export default async function AuthenticatorCodePage({ searchParams }: PageProps<"/account/authenticator-code">) {
  const sp = await searchParams;
  const callbackUrl = safeCallbackPath(sp.callbackUrl);
  const pending = await readTotpPending();
  const t = await getTranslations("auth");

  return (
    <div className="mx-auto max-w-md px-5 pb-20 pt-10 sm:px-8">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
      {pending ? (
        <>
          <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("authenticator.title")}</h1>
          <p className="mt-3 text-sm text-charcoal/65">{t("authenticator.intro")}</p>
          <div className="mt-8">
            <AuthenticatorCodeForm callbackUrl={callbackUrl} />
          </div>
        </>
      ) : (
        <>
          <h1 className="mt-2 font-serif text-4xl text-charcoal">{t("verify.timedOutTitle")}</h1>
          <p className="mt-3 text-sm text-charcoal/65">{t("verify.timedOut")}</p>
          <Link href={`/account/login?callbackUrl=${encodeURIComponent(callbackUrl)}`} className="mt-6 inline-block text-sm font-medium text-gold-deep underline-offset-4 hover:underline">
            {t("verify.goToSignIn")}
          </Link>
        </>
      )}
    </div>
  );
}
