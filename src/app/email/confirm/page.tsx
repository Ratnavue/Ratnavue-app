import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { verifyConfirmToken } from "@/lib/email-unsubscribe";
import { ConfirmSubscriptionButton } from "@/components/layout/ConfirmSubscriptionButton";
import Link from "@/components/ui/MarketLink";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("emailPages");
  return { title: t("confirmMeta"), robots: { index: false, follow: false } };
}

// Where the footer sign-up's confirmation email lands. A button, not an
// automatic confirm on opening, so a mail scanner following the link
// can't sign anyone up.
export default async function ConfirmSubscriptionPage({ searchParams }: PageProps<"/email/confirm">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const s = one(sp.s);
  const t = one(sp.t);
  const valid = verifyConfirmToken(s, t);
  const tr = await getTranslations("emailPages");

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-5 py-28 text-center">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{tr("arrivalsKicker")}</p>
      {valid ? (
        <>
          <h1 className="mt-3 font-serif text-3xl text-charcoal">{tr("confirmTitle")}</h1>
          <p className="mt-3 text-sm text-charcoal/65">{tr("confirmBody")}</p>
          <ConfirmSubscriptionButton s={s} t={t} />
        </>
      ) : (
        <>
          <h1 className="mt-3 font-serif text-3xl text-charcoal">{tr("invalidTitle")}</h1>
          <p className="mt-3 text-sm text-charcoal/65">{tr("invalidConfirm")}</p>
        </>
      )}
      <Link href="/gems" className="mt-6 text-sm text-gold-deep underline-offset-4 hover:underline">{tr("browseGems")}</Link>
    </div>
  );
}
