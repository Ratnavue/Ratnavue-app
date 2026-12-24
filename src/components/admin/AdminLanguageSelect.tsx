"use client";

import { useId } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Globe } from "lucide-react";
import { setLocale } from "@/actions/locale";
import { LANGUAGE_LABELS } from "@/lib/language-names";
import { useBusyTransition } from "@/lib/hooks/useBusy";

/** The back office's language, in the sidebar. The same choice as the
 * storefront's LocaleSwitcher (one cookie, and the account's saved language
 * for its emails); admin pages that are translated follow it. */
export function AdminLanguageSelect({ locale, customLocales }: { locale: string; customLocales: { code: string; nativeName: string }[] }) {
  const t = useTranslations("admin.sidebar");
  const id = useId();
  const router = useRouter();
  const [pending, startTransition] = useBusyTransition();
  const languages = [
    ...Object.entries(LANGUAGE_LABELS).map(([code, { name }]) => ({ code, name })),
    ...customLocales.map((l) => ({ code: l.code, name: l.nativeName })),
  ];

  return (
    <div className="flex items-center gap-2 px-3">
      <Globe size={13} className="shrink-0 text-cream/40" aria-hidden />
      <label htmlFor={id} className="sr-only">{t("language")}</label>
      <select
        id={id}
        value={locale}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value;
          startTransition(async () => {
            await setLocale(next);
            router.refresh();
          });
        }}
        className="min-w-0 flex-1 rounded border border-white/15 bg-transparent px-2 py-1 text-xs text-cream/70 hover:text-cream focus:outline-none focus-visible:ring-1 focus-visible:ring-cream/50 disabled:opacity-50"
      >
        {languages.map((l) => (
          <option key={l.code} value={l.code} className="bg-night text-cream">{l.name}</option>
        ))}
      </select>
    </div>
  );
}
