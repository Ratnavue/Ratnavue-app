"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { createStaffAccount } from "@/actions/staff";
import { Input, Label, Select, FieldError, FieldHint } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { EmailLanguageSelect } from "@/components/admin/EmailLanguageSelect";
import { Modal } from "@/components/ui/Modal";
import { STAFF_AREAS } from "@/lib/staff-permissions";
import { useBusyState } from "@/lib/hooks/useBusy";
import { useAdminMessage } from "@/lib/hooks/useAdminMessage";

/** Registers a restricted back-office (STAFF) account directly with a
 * predefined password — same pattern as CreateWholesaleAccountForm.
 * The permission checkboxes pick which areas they get; marketScope decides which store
 * (see User.staffMarketScope's own schema comment); nothing else in the
 * admin back office is ever available to a STAFF account, regardless of
 * scope. */
export function CreateStaffAccountForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useBusyState(false);
  const t = useTranslations("admin.people.staff");
  const tAreas = useTranslations("admin.people.areas");
  const tCommon = useTranslations("admin.common");
  const message = useAdminMessage();

  async function handleSubmit(formData: FormData) {
    setError(null);
    setPending(true);
    try {
      const result = await createStaffAccount(formData);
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
      <Button type="button" variant="gold" onClick={() => setOpen(true)}>{t("create")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("createTitle")}>
        <form action={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="sa-name">{t("name")}</Label>
            <Input id="sa-name" name="name" required />
          </div>
          <div>
            <Label htmlFor="sa-email">{t("email")}</Label>
            <Input id="sa-email" name="email" type="email" required />
          </div>
          <div>
            <Label htmlFor="sa-marketScope">{t("storeAccess")}</Label>
            <Select id="sa-marketScope" name="marketScope" defaultValue="intl">
              <option value="intl">{t("intlOnly")}</option>
              <option value="lk">{t("lkOnly")}</option>
              <option value="both">{t("bothStores")}</option>
            </Select>
            <FieldHint>{t("storeHint")}</FieldHint>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-charcoal">{t("canManage")}</legend>
            <div className="space-y-2">
              {STAFF_AREAS.map((area) => (
                <label key={area} className="flex items-start gap-2 text-sm text-charcoal/80">
                  <input type="checkbox" name="permissions" value={area} defaultChecked={area === "orders"} className="mt-1 accent-gold" />
                  <span>
                    <span className="font-medium text-charcoal">{tAreas(`${area}.label`)}</span>
                    <span className="block text-xs text-charcoal/55">{tAreas(`${area}.description`)}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <EmailLanguageSelect id="sa-locale" />
          <div>
            <Label htmlFor="sa-temporaryPassword">{t("tempPassword")}</Label>
            <Input id="sa-temporaryPassword" name="temporaryPassword" minLength={8} required />
            <p className="mt-1 text-xs text-charcoal/45">{t("tempPasswordHint")}</p>
          </div>
          <FieldError>{error ?? undefined}</FieldError>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tCommon("cancel")}</Button>
            <Button type="submit" variant="gold" disabled={pending}>
              {pending ? t("creating") : t("createAccount")}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
