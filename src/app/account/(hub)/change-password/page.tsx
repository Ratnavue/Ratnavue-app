import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ChangePasswordForm } from "@/components/quote/ChangePasswordForm";
import { TwoFactorEmailCard } from "@/components/account/TwoFactorEmailCard";
import { AuthenticatorCard } from "@/components/account/AuthenticatorCard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.password");
  return { title: t("title") };
}

export default async function ChangePasswordPage() {
  const session = await auth();
  if (!session?.user) return null; // proxy.ts guards this route

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { mustChangePassword: true, twoFactorEmail: true, passwordHash: true, totpEnabledAt: true, totpBackupCodes: true },
  });

  const [t, locale] = await Promise.all([getTranslations("account"), getLocale()]);

  return (
    <div className="w-full">
      <p className="text-xs uppercase tracking-widest text-gold-deep">{t("kicker")}</p>
      <h1 className="mt-2 font-serif text-3xl text-charcoal">{t("password.title")}</h1>
      {user?.mustChangePassword && (
        <p className="mt-2 max-w-md text-sm text-amber-800">
          {t("password.mustChange")}
        </p>
      )}
      <div className="mt-8">
        <ChangePasswordForm />
      </div>

      <h2 className="mt-12 font-serif text-2xl text-charcoal">{t("password.security")}</h2>
      <div className="mt-4 space-y-4">
        <AuthenticatorCard
          enabledOn={user?.totpEnabledAt ? user.totpEnabledAt.toLocaleDateString(locale) : null}
          backupLeft={user?.totpBackupCodes.length ?? 0}
          hasPassword={!!user?.passwordHash}
        />
        <TwoFactorEmailCard enabled={!!user?.twoFactorEmail} hasPassword={!!user?.passwordHash} />
      </div>
    </div>
  );
}
