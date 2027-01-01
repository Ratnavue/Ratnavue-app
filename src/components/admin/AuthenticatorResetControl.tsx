"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { adminTurnOffAuthenticator } from "@/actions/authenticator";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Button } from "@/components/ui/Button";
import { useBusyState } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

/** Shows that an account signs in with an authenticator app, and lets the
 * admin turn it off for someone who lost their phone and backup codes
 * (actions/authenticator.ts). Nothing while it's off. A plain onClick flow:
 * confirm() must not be awaited inside a <form action>. */
export function AuthenticatorResetControl({ userId, name, enabled }: { userId: string; name: string; enabled: boolean }) {
  const router = useRouter();
  const confirm = useConfirm();
  const t = useTranslations("admin.people.authenticator");
  const tCommon = useTranslations("admin.common");
  const message = useAdminMessage();
  const [pending, setPending] = useBusyState(false);
  const [error, setError] = useState<string | null>(null);

  if (!enabled) return null;

  async function handleClick() {
    if (!(await confirm(t("confirm", { name }), { confirmLabel: t("turnOff"), cancelLabel: tCommon("cancel") }))) return;
    setError(null);
    setPending(true);
    try {
      const result = await adminTurnOffAuthenticator(userId);
      if (!result.ok) setError(message(result.error));
      else router.refresh();
    } catch {
      setError(tCommon("failed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="inline-block rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-xs text-gold-deep">{t("on")}</span>
      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={handleClick}>{t("turnOff")}</Button>
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
