"use client";

import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { resendEmailCode, submitEmailCode, type ActionResult } from "@/actions/auth";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";
import { useBusy } from "@/lib/hooks/useBusy";

const initialState: ActionResult = { ok: false, error: "" };

export function VerifyCodeForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, formAction, pending] = useActionState(async (_prev: ActionResult, formData: FormData) => submitEmailCode(formData), initialState);
  const [resending, startResend] = useTransition();
  const [resent, setResent] = useState<ActionResult | null>(null);
  useBusy(pending);
  const t = useTranslations("auth.verify");

  function resend() {
    setResent(null);
    startResend(async () => setResent(await resendEmailCode()));
  }

  return (
    <div className="space-y-5">
      <form action={formAction} className="space-y-5">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <div>
          <Label htmlFor="code">{t("code")}</Label>
          <Input
            id="code"
            name="code"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            autoFocus
            className="text-center font-mono text-2xl tracking-[0.5em]"
          />
        </div>
        {!state.ok && state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
          {pending ? t("checking") : t("submit")}
        </Button>
      </form>
      <div className="text-center text-sm text-charcoal/65">
        {t.rich("didntGet", {
          resend: (chunks) => (
            <button type="button" onClick={resend} disabled={resending} className="font-medium text-gold-deep underline-offset-4 hover:underline disabled:opacity-60">
              {resending ? t("resending") : chunks}
            </button>
          ),
        })}
        {resent && <p role="status" className={`mt-2 ${resent.ok ? "text-gold-deep" : "text-red-700"}`}>{resent.ok ? t("resent") : resent.error}</p>}
      </div>
    </div>
  );
}
