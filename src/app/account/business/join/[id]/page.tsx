import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { joinBusinessTeam } from "@/actions/business-invite";
import { Button, LinkButton } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Join a Business Team", robots: { index: false } };

// A team owner's invite link. Signed-out visitors are sent to sign in by
// proxy.ts and come back here. Nothing happens until the customer presses
// Join (see actions/business-invite.ts for why).
export default async function JoinBusinessPage({ params }: PageProps<"/account/business/join/[id]">) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user) notFound();

  const [business, me] = await Promise.all([
    prisma.businessAccount.findUnique({ where: { id }, select: { id: true, name: true } }),
    prisma.user.findUnique({ where: { id: session.user.id }, select: { businessAccountId: true } }),
  ]);
  if (!business) notFound();

  const alreadyMember = me?.businessAccountId === business.id;
  const onAnotherTeam = !!me?.businessAccountId && !alreadyMember;

  return (
    <div className="mx-auto max-w-md px-5 pb-20 pt-10 sm:px-8">
      <p className="text-xs uppercase tracking-widest text-gold-deep">Business</p>
      <h1 className="mt-2 font-serif text-4xl text-charcoal">Join {business.name}?</h1>
      {alreadyMember ? (
        <>
          <p className="mt-3 text-sm text-charcoal/65">You&apos;re already on this team.</p>
          <div className="mt-8"><LinkButton href="/account/business">Go to the business account</LinkButton></div>
        </>
      ) : onAnotherTeam ? (
        <>
          <p className="mt-3 text-sm text-charcoal/65">You&apos;re already on another business team, so you can&apos;t join this one.</p>
          <div className="mt-8"><LinkButton href="/account">Back to my account</LinkButton></div>
        </>
      ) : (
        <>
          <p className="mt-3 text-sm text-charcoal/65">
            The team&apos;s owner will see your name and email address, and every order you place from now on. Only join a team you know.
          </p>
          <form action={joinBusinessTeam} className="mt-8 flex flex-wrap gap-3">
            <input type="hidden" name="businessId" value={business.id} />
            <Button type="submit">Join the team</Button>
            <LinkButton href="/account" variant="outline">No thanks</LinkButton>
          </form>
        </>
      )}
    </div>
  );
}
