"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { enterShareCodeAction } from "@/actions/external-share";
import { Button } from "@/components/ui/Button";
import { FieldError, Input, Label } from "@/components/ui/Field";
import { useBusyTransition } from "@/lib/hooks/useBusy";

/** Asks for the code that opens a shared request. */
export function ShareCodeForm({ token }: { token: string }) {
  const router = useRouter();
  const t = useTranslations("sharedRequest");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();
  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const code = String(new FormData(e.currentTarget).get("code") ?? "");
        setError(null);
        startTransition(async () => {
          try {
            const result = await enterShareCodeAction(token, code);
            if (result.ok) router.refresh();
            else setError(t(`errors.${result.error}`));
          } catch {
            setError(t("errors.generic"));
          }
        });
      }}
    >
      <div>
        <Label htmlFor="share-code">{t("code")}</Label>
        <Input id="share-code" name="code" required maxLength={32} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} className="font-mono uppercase tracking-widest" />
      </div>
      <FieldError>{error ?? undefined}</FieldError>
      <Button type="submit" variant="gold" disabled={pending} className="w-full">{pending ? t("checking") : t("open")}</Button>
    </form>
  );
}
