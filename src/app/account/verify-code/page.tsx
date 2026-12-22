import type { Metadata } from "next";
import Link from "@/components/ui/MarketLink";
import { prisma } from "@/lib/prisma";
import { readPendingSignin } from "@/lib/email-codes";
import { safeCallbackPath } from "@/lib/utils";
import { VerifyCodeForm } from "@/components/quote/VerifyCodeForm";

export const metadata: Metadata = { title: "Enter your code", robots: { index: false, follow: false } };

/** "a•••@example.com" — enough to recognise, not to read off a screen. */
function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 1)}•••@${domain}`;
}

// The step after a right password, when the account still needs a code
// from its email: a new account verifying its address, or two-step
// sign-in (lib/email-codes.ts). Public: the visitor isn't signed in yet.
export default async function VerifyCodePage({ searchParams }: PageProps<"/account/verify-code">) {
  const sp = await searchParams;
  const callbackUrl = safeCallbackPath(sp.callbackUrl);
  const pending = await readPendingSignin();
  const user = pending ? await prisma.user.findUnique({ where: { id: pending.userId }, select: { email: true } }) : null;

  return (
    <div className="mx-auto max-w-md px-5 pb-20 pt-10 sm:px-8">
      <p className="text-xs uppercase tracking-widest text-gold-deep">Account</p>
      {pending && user ? (
        <>
          <h1 className="mt-2 font-serif text-4xl text-charcoal">{pending.purpose === "verify" ? "Verify your email" : "Check your email"}</h1>
          <p className="mt-3 text-sm text-charcoal/65">
            {pending.purpose === "verify"
              ? `We've sent a 6-digit code to ${maskEmail(user.email)}. Enter it to finish creating your account.`
              : `Two-step sign-in is on for this account. We've sent a 6-digit code to ${maskEmail(user.email)}.`}
          </p>
          <div className="mt-8">
            <VerifyCodeForm callbackUrl={callbackUrl} />
          </div>
        </>
      ) : (
        <>
          <h1 className="mt-2 font-serif text-4xl text-charcoal">Sign in again</h1>
          <p className="mt-3 text-sm text-charcoal/65">This sign-in has timed out. Please sign in again and we&apos;ll send a new code.</p>
          <Link href={`/account/login?callbackUrl=${encodeURIComponent(callbackUrl)}`} className="mt-6 inline-block text-sm font-medium text-gold-deep underline-offset-4 hover:underline">
            Go to sign in
          </Link>
        </>
      )}
    </div>
  );
}
