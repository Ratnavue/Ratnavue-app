import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseFrequency } from "@/lib/marketing-emails-shared";
import { EmailPreferencesForm } from "@/components/account/EmailPreferencesForm";

export const metadata: Metadata = { title: "Email Preferences" };

export default async function EmailPreferencesPage() {
  const session = await auth();
  if (!session?.user) return null; // proxy.ts guards this route

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true, emailCartReminders: true, newArrivalsGems: true, newArrivalsJewelry: true, newArrivalsFrequency: true },
  });
  if (!user) return null;

  return (
    <div className="w-full">
      <p className="text-xs uppercase tracking-widest text-gold-deep">Account</p>
      <h1 className="mt-2 font-serif text-3xl text-charcoal">Email Preferences</h1>
      <p className="mt-2 max-w-xl text-sm text-charcoal/65">
        Choose what we send to {user.email}. Emails about your orders, requests and account always arrive.
      </p>
      <div className="mt-8">
        <EmailPreferencesForm
          initial={{
            cartReminders: user.emailCartReminders,
            newArrivalsGems: user.newArrivalsGems,
            newArrivalsJewelry: user.newArrivalsJewelry,
            frequency: parseFrequency(user.newArrivalsFrequency),
          }}
        />
      </div>
    </div>
  );
}
