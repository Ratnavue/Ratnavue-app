"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { SUPPORTED_LOCALES, LOCALE_COOKIE, type AppLocale } from "@/i18n/request";
import { getActiveCustomLocales } from "@/lib/locales";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// A year — this is a customer's standing language preference, not a
// session-scoped setting, so it should survive well past a single visit
// (same reasoning as any other long-lived preference cookie).
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export async function setLocale(locale: AppLocale): Promise<void> {
  const isBuiltIn = (SUPPORTED_LOCALES as readonly string[]).includes(locale);
  if (!isBuiltIn) {
    const customLocales = await getActiveCustomLocales();
    if (!customLocales.some((l) => l.code === locale)) return;
  }
  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE, locale, {
    maxAge: COOKIE_MAX_AGE_SECONDS,
    path: "/",
    sameSite: "lax",
  });
  // A signed-in customer's emails follow the language they pick.
  const session = await auth();
  if (session?.user?.id) {
    await prisma.user.update({ where: { id: session.user.id }, data: { locale } }).catch((error) => console.warn("Could not save the account's language:", error));
  }
  // The locale is read in the root layout (via src/i18n/request.ts), so
  // every route needs to re-render under the new language — "layout"
  // scope invalidates from the very top rather than just the current page.
  revalidatePath("/", "layout");
}
