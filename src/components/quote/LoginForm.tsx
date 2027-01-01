"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/MarketLink";
import { authenticateWithCredentials, requestSignInCode, signInWithGoogle } from "@/actions/auth";
import type { ActionResult } from "@/actions/auth";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";
import { useBusy } from "@/lib/hooks/useBusy";
import { FormBusy } from "@/components/layout/BusyOverlay";

const initialState: ActionResult = { ok: false, error: "" };

export function LoginForm({ callbackUrl, googleEnabled }: { callbackUrl: string; googleEnabled: boolean }) {
  const [state, formAction, pending] = useActionState(
    async (_prev: ActionResult, formData: FormData) => authenticateWithCredentials(formData),
    initialState
  );
  // "Email me a sign-in code": the same page, with just the email field.
  const [withCode, setWithCode] = useState(false);
  const [codeState, codeAction, codePending] = useActionState(
    async (_prev: ActionResult, formData: FormData) => requestSignInCode(formData),
    initialState
  );
  useBusy(pending || codePending);
  const t = useTranslations("auth");

  const switchLink = (label: string) => (
    <p className="text-center text-sm">
      <button type="button" onClick={() => setWithCode(!withCode)} className="font-medium text-gold-deep underline-offset-4 hover:underline">
        {label}
      </button>
    </p>
  );

  return (
    <div className="space-y-6">
      {withCode ? (
        <>
          <form action={codeAction} className="space-y-5">
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            <p className="text-sm text-charcoal/65">{t("login.codeIntro")}</p>
            <div>
              <Label htmlFor="code-email">{t("email")}</Label>
              <Input id="code-email" name="email" type="email" required autoComplete="email" autoFocus />
            </div>
            {!codeState.ok && codeState.error && <p className="text-sm text-red-700">{codeState.error}</p>}
            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={codePending}>
              {codePending ? t("login.sendingCode") : t("login.sendCode")}
            </Button>
          </form>
          {switchLink(t("login.usePassword"))}
        </>
      ) : (
      <>
      <form action={formAction} className="space-y-5">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <div>
          <Label htmlFor="email">{t("email")}</Label>
          <Input id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="mb-0">{t("password")}</Label>
            <Link href="/account/forgot-password" className="mb-1.5 text-xs text-charcoal/60 underline-offset-2 hover:text-charcoal hover:underline">
              {t("login.forgot")}
            </Link>
          </div>
          <Input id="password" name="password" type="password" required autoComplete="current-password" />
        </div>
        {!state.ok && state.error && <p className="text-sm text-red-700">{state.error}</p>}
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
          {pending ? t("login.signingIn") : t("login.submit")}
        </Button>
      </form>
      {switchLink(t("login.useCode"))}
      </>
      )}

      {googleEnabled && (
        <>
          <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-charcoal/65">
            <div className="h-px flex-1 bg-border-subtle" />
            {t("login.or")}
            <div className="h-px flex-1 bg-border-subtle" />
          </div>
          <form action={signInWithGoogle}>
            <FormBusy />
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            <Button type="submit" variant="outline" size="lg" className="w-full">
              {t("login.google")}
            </Button>
          </form>
        </>
      )}

      <p className="text-center text-sm text-charcoal/60">
        {t.rich("login.newHere", {
          link: (chunks) => (
            <Link href="/account/register" className="underline hover:text-charcoal">
              {chunks}
            </Link>
          ),
        })}
      </p>
    </div>
  );
}
