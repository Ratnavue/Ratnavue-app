"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { createWholesaleAccount } from "@/actions/wholesale";
import { Input, Label, FieldError } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { EmailLanguageSelect } from "@/components/admin/EmailLanguageSelect";
import { Modal } from "@/components/ui/Modal";
import { useBusyState } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

/** Registers a wholesale customer directly with a predefined password,
 * rather than waiting for them to self-register and apply — for a
 * business the admin is onboarding by hand. Created already APPROVED,
 * same as approving a self-submitted application does. */
export function CreateWholesaleAccountForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useBusyState(false);
  const t = useTranslations("admin.people.wholesale");
  const tStaff = useTranslations("admin.people.staff");
  const tCommon = useTranslations("admin.common");
  const message = useAdminMessage();

  async function handleSubmit(formData: FormData) {
    setError(null);
    setPending(true);
    try {
      const result = await createWholesaleAccount(formData);
      if (!result.ok) {
        setError(message(result.error));
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError(tCommon("failed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button type="button" variant="gold" onClick={() => setOpen(true)}>{t("register")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("registerTitle")}>
        <form action={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="wa-name">{t("contactName")}</Label>
            <Input id="wa-name" name="name" required />
          </div>
          <div>
            <Label htmlFor="wa-email">{tStaff("email")}</Label>
            <Input id="wa-email" name="email" type="email" required />
          </div>
          <div>
            <Label htmlFor="wa-businessName">{t("businessName")}</Label>
            <Input id="wa-businessName" name="businessName" required />
          </div>
          <div>
            <Label htmlFor="wa-businessRegNo">{t("businessRegNo")}</Label>
            <Input id="wa-businessRegNo" name="businessRegNo" required />
          </div>
          <EmailLanguageSelect id="wa-locale" />
          <div>
            <Label htmlFor="wa-temporaryPassword">{tStaff("tempPassword")}</Label>
            <Input id="wa-temporaryPassword" name="temporaryPassword" minLength={8} required />
            <p className="mt-1 text-xs text-charcoal/45">{t("tempPasswordHint")}</p>
          </div>
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>
              {pending ? tStaff("creating") : tStaff("createAccount")}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
