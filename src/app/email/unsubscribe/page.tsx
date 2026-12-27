import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { verifyUnsubscribeToken } from "@/lib/email-unsubscribe";
import { UnsubscribeButton } from "@/components/account/UnsubscribeButton";
import Link from "@/components/ui/MarketLink";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("emailPages");
  return { title: t("unsubscribeMeta"), robots: { index: false, follow: false } };
}

// Where the "Unsubscribe" link in a cart reminder or new-arrivals email
// lands. Asks before changing anything (a link scanner opening the URL
// mustn't unsubscribe anyone), and works signed out.
export default async function UnsubscribePage({ searchParams }: PageProps<"/email/unsubscribe">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const u = one(sp.u);
  const l = one(sp.l);
  const t = one(sp.t);
  const valid = verifyUnsubscribeToken(u, l, t);
  const tr = await getTranslations("emailPages");

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-5 py-28 text-center">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{tr("prefsKicker")}</p>
      {valid ? (
        <>
          <h1 className="mt-3 font-serif text-3xl text-charcoal">{tr("unsubscribeTitle", { list: tr.has(`lists.${l}`) ? tr(`lists.${l}`) : l })}</h1>
          <p className="mt-3 text-sm text-charcoal/65">{tr("stillGet")}</p>
          <UnsubscribeButton u={u} l={l} t={t} />
        </>
      ) : (
        <>
          <h1 className="mt-3 font-serif text-3xl text-charcoal">{tr("invalidTitle")}</h1>
          <p className="mt-3 text-sm text-charcoal/65">{tr("invalidUnsubscribe")}</p>
        </>
      )}
      <Link href="/account/email-preferences" className="mt-6 text-sm text-gold-deep underline-offset-4 hover:underline">
        {tr("manage")}
      </Link>
    </div>
  );
}
