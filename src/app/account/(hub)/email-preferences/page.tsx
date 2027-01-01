import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseFrequency } from "@/lib/marketing-emails-shared";
import { EmailPreferencesForm } from "@/components/account/EmailPreferencesForm";
import { SecondEmailCard } from "@/components/account/SecondEmailCard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.emailPrefs");
  return { title: t("title") };
}

export default async function EmailPreferencesPage() {
  const session = await auth();
  if (!session?.user) return null; // proxy.ts guards this route

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true, secondaryEmail: true, pendingSecondaryEmail: true, emailCartReminders: true, newArrivalsGems: true, newArrivalsJewelry: true, newArrivalsFrequency: true },
  });
  if (!user) return null;
  const t = await getTranslations("account");

  return (
    <div className="w-full">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
      <h1 className="mt-2 font-serif text-3xl text-charcoal">{t("emailPrefs.title")}</h1>
      <p className="mt-2 max-w-xl text-sm text-charcoal/65">
        {t("emailPrefs.intro", { email: user.email })}
      </p>
      <div className="mt-8">
        <SecondEmailCard current={user.secondaryEmail} pending={user.pendingSecondaryEmail} />
      </div>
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
