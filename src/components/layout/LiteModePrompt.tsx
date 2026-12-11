"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Zap, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useLiteMode } from "@/components/providers/LiteModeProvider";
import { shouldOfferLite } from "@/lib/lite-mode-shared";

const DISMISSED_KEY = "rv_lite_prompt_dismissed";
const DELAY_MS = 2500;

// Offers the lite version to a phone visitor who hasn't chosen yet, a moment
// after the page shows. Either button saves the choice (no more asking); the
// close button only hides it until the next visit.
export function LiteModePrompt({ path, suppressed = false }: { path: string; suppressed?: boolean }) {
  const t = useTranslations("liteMode");
  const { choice, setLite } = useLiteMode();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (choice !== null || suppressed) return;
    const isPhone = window.matchMedia("(max-width: 767px)").matches && window.matchMedia("(pointer: coarse)").matches;
    const dismissed = sessionStorage.getItem(DISMISSED_KEY) === "1";
    if (!shouldOfferLite({ choice, path, isPhone, dismissed })) return;
    const timer = setTimeout(() => setOpen(true), DELAY_MS);
    return () => clearTimeout(timer);
  }, [choice, path, suppressed]);

  if (!open || choice !== null || suppressed) return null;

  const dismiss = () => {
    sessionStorage.setItem(DISMISSED_KEY, "1");
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-labelledby="lite-prompt-title"
      aria-describedby="lite-prompt-body"
      className="animate-pop-in fixed inset-x-3 bottom-3 z-[70] rounded-2xl border border-border-subtle bg-surface p-4 text-charcoal shadow-xl"
      style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
    >
      <button type="button" onClick={dismiss} aria-label={t("close")} className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-charcoal/60 hover:bg-charcoal/5">
        <X className="h-4 w-4" />
      </button>
      <div className="flex gap-3 pr-8">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold/20 text-gold-deep">
          <Zap className="h-4 w-4" />
        </span>
        <div>
          <p id="lite-prompt-title" className="font-serif text-lg leading-snug">{t("title")}</p>
          <p id="lite-prompt-body" className="mt-1 text-sm text-charcoal/75">{t("body")}</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setLite(false)}>{t("keepFull")}</Button>
        <Button type="button" variant="primary" size="sm" onClick={() => setLite(true)}>{t("switch")}</Button>
      </div>
    </div>
  );
}
