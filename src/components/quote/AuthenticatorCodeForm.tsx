"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { submitAuthenticatorCode, type ActionResult } from "@/actions/auth";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";
import { useBusy } from "@/lib/hooks/useBusy";

const initialState: ActionResult = { ok: false, error: "" };

/** The app's 6-digit code, or (after "Use a backup code") one of the backup codes. */
export function AuthenticatorCodeForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, formAction, pending] = useActionState(async (_prev: ActionResult, formData: FormData) => submitAuthenticatorCode(formData), initialState);
  const [backup, setBackup] = useState(false);
  useBusy(pending);
  const t = useTranslations("auth.authenticator");

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <div>
        <Label htmlFor="code">{backup ? t("backupLabel") : t("codeLabel")}</Label>
        {backup ? (
          <Input key="backup" id="code" name="code" required autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={12} autoFocus className="text-center font-mono text-xl tracking-[0.2em]" />
        ) : (
          <Input
            key="app"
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
        )}
      </div>
      {!state.ok && state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
        {pending ? t("checking") : t("submit")}
      </Button>
      <p className="text-center text-sm text-charcoal/65">
        <button type="button" onClick={() => setBackup(!backup)} className="font-medium text-gold-deep underline-offset-4 hover:underline">
          {backup ? t("useApp") : t("useBackup")}
        </button>
      </p>
      <p className="text-center text-xs text-charcoal/55">{t("lost")}</p>
    </form>
  );
}
