"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { subscribeToNewArrivals } from "@/actions/newsletter";

/** The footer's new-arrivals sign-up for guests (actions/newsletter.ts). */
export function NewsletterSignup() {
  const t = useTranslations("newsletter");
  const [email, setEmail] = useState("");
  const [gems, setGems] = useState(true);
  const [jewelry, setJewelry] = useState(true);
  const [frequency, setFrequency] = useState<"weekly" | "daily">("weekly");
  const [website, setWebsite] = useState("");
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setResult(null);
    startTransition(async () => {
      const res = await subscribeToNewArrivals({ email, gems, jewelry, frequency, website });
      setResult(res.ok ? { ok: true, text: t("checkInbox") } : { ok: false, text: t(res.error) });
    });
  }

  const chip = (on: boolean) =>
    `inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-sm ring-1 transition-colors ${on ? "bg-gold/15 text-gold-deep ring-gold/40" : "text-charcoal/70 ring-border-subtle hover:ring-gold/30"}`;

  if (result?.ok) {
    return (
      <div className="rounded-2xl border border-gold/25 bg-surface/60 p-5 sm:p-6">
        <p className="font-serif text-xl text-charcoal">{t("title")}</p>
        <p role="status" className="mt-2 text-sm text-gold-deep">{result.text}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-gold/25 bg-surface/60 p-5 sm:p-6 lg:flex lg:items-center lg:gap-10">
      <div className="lg:max-w-sm">
        <p className="font-serif text-xl text-charcoal">{t("title")}</p>
        <p className="mt-1 text-sm text-charcoal/70">{t("body")}</p>
      </div>
      <div className="mt-4 flex-1 lg:mt-0">
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="newsletter-email">{t("emailLabel")}</label>
          <input
            id="newsletter-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t("emailPlaceholder")}
            className="min-h-11 flex-1 rounded-full border border-border-subtle bg-surface px-4 text-sm text-charcoal placeholder:text-charcoal/45 focus:border-gold/60 focus:outline-none"
          />
          {/* A field people never see, for catching bots. */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" aria-hidden />
          <button type="submit" disabled={pending} className="min-h-11 rounded-full bg-gold px-6 text-sm font-medium text-night transition-colors hover:bg-gold-soft disabled:opacity-60">
            {pending ? t("sending") : t("subscribe")}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className={chip(gems)}>
            <input type="checkbox" checked={gems} onChange={(e) => setGems(e.target.checked)} className="sr-only" />
            {t("gemstones")}
          </label>
          <label className={chip(jewelry)}>
            <input type="checkbox" checked={jewelry} onChange={(e) => setJewelry(e.target.checked)} className="sr-only" />
            {t("jewelry")}
          </label>
          <span className="mx-1 h-4 w-px bg-border-subtle" aria-hidden />
          {(["weekly", "daily"] as const).map((f) => (
            <label key={f} className={chip(frequency === f)}>
              <input type="radio" name="newsletter-frequency" checked={frequency === f} onChange={() => setFrequency(f)} className="sr-only" />
              {t(f)}
            </label>
          ))}
        </div>
        {result && !result.ok && <p role="alert" className="mt-2 text-sm text-red-600">{result.text}</p>}
      </div>
    </form>
  );
}
