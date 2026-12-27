"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { changePassword } from "@/actions/account";
import { Input, Label, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { useBusyState } from "@/lib/hooks/useBusy";

export function ChangePasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useBusyState(false);
  const t = useTranslations("auth");

  async function handleSubmit(formData: FormData) {
    setError(null);
    setSaved(false);
    setPending(true);
    try {
      const result = await changePassword(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(true);
    } catch {
      setError(t("genericError"));
    } finally {
      setPending(false);
    }
  }

  return (
    <form action={handleSubmit} className="max-w-sm space-y-4">
      <div>
        <Label htmlFor="currentPassword">{t("changePassword.current")}</Label>
        <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
      </div>
      <div>
        <Label htmlFor="newPassword">{t("changePassword.new")}</Label>
        <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <FieldError>{error ?? undefined}</FieldError>
      {saved && !error && <p className="text-sm text-green-700">{t("changePassword.saved")}</p>}
      <Button type="submit" variant="gold" disabled={pending}>
        {pending ? t("changePassword.saving") : t("changePassword.submit")}
      </Button>
    </form>
  );
}
