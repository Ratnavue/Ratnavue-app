import type { Metadata } from "next";
import { verifyConfirmToken } from "@/lib/email-unsubscribe";
import { ConfirmSubscriptionButton } from "@/components/layout/ConfirmSubscriptionButton";
import Link from "@/components/ui/MarketLink";

export const metadata: Metadata = { title: "Confirm subscription", robots: { index: false, follow: false } };

// Where the footer sign-up's confirmation email lands. A button, not an
// automatic confirm on opening, so a mail scanner following the link
// can't sign anyone up.
export default async function ConfirmSubscriptionPage({ searchParams }: PageProps<"/email/confirm">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const s = one(sp.s);
  const t = one(sp.t);
  const valid = verifyConfirmToken(s, t);

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-5 py-28 text-center">
      <p className="text-xs uppercase tracking-widest text-gold-deep">New arrivals</p>
      {valid ? (
        <>
          <h1 className="mt-3 font-serif text-3xl text-charcoal">Confirm your subscription</h1>
          <p className="mt-3 text-sm text-charcoal/65">We&apos;ll email you when new pieces are listed. You can unsubscribe from any of those emails.</p>
          <ConfirmSubscriptionButton s={s} t={t} />
        </>
      ) : (
        <>
          <h1 className="mt-3 font-serif text-3xl text-charcoal">This link isn&apos;t valid</h1>
          <p className="mt-3 text-sm text-charcoal/65">It may have been cut off. You can sign up again from the bottom of any page.</p>
        </>
      )}
      <Link href="/gems" className="mt-6 text-sm text-gold-deep underline-offset-4 hover:underline">Browse gemstones</Link>
    </div>
  );
}
