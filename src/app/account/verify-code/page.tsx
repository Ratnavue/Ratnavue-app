import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "@/components/ui/MarketLink";
import { prisma } from "@/lib/prisma";
import { readPendingSignin } from "@/lib/email-codes";
import { safeCallbackPath } from "@/lib/utils";
import { VerifyCodeForm } from "@/components/quote/VerifyCodeForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.verify");
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** "a•••@example.com" — enough to recognise, not to read off a screen. */
function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 1)}•••@${domain}`;
}

// The step after a right password, when the account still needs a code
// from its email (a new account verifying its address, or two-step
// sign-in), or after "Email me a sign-in code" (lib/email-codes.ts).
// Public: the visitor isn't signed in yet.
export default async function VerifyCodePage({ searchParams }: PageProps<"/account/verify-code">) {
  const sp = await searchParams;
  const callbackUrl = safeCallbackPath(sp.callbackUrl);
  const pending = await readPendingSignin();
  const t = await getTranslations("auth");
  // A code-only sign-in shows the same page for every address, account or
  // not (see requestSignInCode), so it never looks the account up.
  const codeOnly = pending?.purpose === "signin";
  const user = pending && !codeOnly ? await prisma.user.findUnique({ where: { id: pending.userId }, select: { email: true } }) : null;

  return (
    <div className="mx-auto max-w-md px-5 pb-20 pt-10 sm:px-8">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
      {pending && (codeOnly || user) ? (
        <>
          <h1 className="mt-2 font-serif text-4xl text-charcoal">{pending.purpose === "verify" ? t("verify.verifyTitle") : t("verify.checkTitle")}</h1>
          <p className="mt-3 text-sm text-charcoal/65">
            {codeOnly || !user
              ? t("verify.signinIntro")
              : pending.purpose === "verify"
                ? t("verify.verifyIntro", { email: maskEmail(user.email) })
                : t("verify.twoStepIntro", { email: maskEmail(user.email) })}
          </p>
          <div className="mt-8">
            <VerifyCodeForm callbackUrl={callbackUrl} />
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
